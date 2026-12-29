import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { PaginationDto, UserDto } from '~/dto';
import {
  ContentReportEntity,
  ContentReviewEntity,
  ExerciseEntity,
  GradedStoryEntity,
  UserStoryProgressEntity,
} from '~/entities';
import { EngagementService } from '../../engagement/service';
import { LexiconService, toPinyin } from '../../lexicon/service';
import { MemoryService } from '../../memory/service';
import { CompleteStoryDto, ReportExerciseDto, StoryFilterDto } from '../dto';

const KEYS = 'ABCDEFGHIJ';
const FIT_PERCENT = 80;

/** Truyện phân cấp và báo lỗi nội dung. */
@Injectable()
export class StoryService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly lexicon: LexiconService,
    private readonly memory: MemoryService,
    private readonly engagement: EngagementService,
  ) {}

  private async knownItems(userId: string | undefined, itemIds: string[]): Promise<Set<string>> {
    if (!userId || !itemIds.length) return new Set();
    const rows = await this.ds.query(
      'SELECT DISTINCT "itemId" FROM memory_cards WHERE "userId" = $1 AND "itemId" = ANY($2::uuid[]) AND reps > 0',
      [userId, itemIds],
    );
    return new Set(rows.map((row: any) => row.itemId));
  }

  private card(row: GradedStoryEntity, known: Set<string>, completed: boolean, userId?: string) {
    const total = row.itemIds.length;
    return {
      id: row.id,
      title: row.title,
      titleVi: row.titleVi || undefined,
      language: row.language,
      level: row.level,
      icon: row.icon || undefined,
      coverUrl: row.pages.find(page => page.imageUrl)?.imageUrl,
      knownPercent:
        userId && total
          ? Math.round((100 * row.itemIds.filter(id => known.has(id)).length) / total)
          : null,
      minutes: row.minutes,
      completed,
    };
  }

  async pagination(body: PaginationDto<StoryFilterDto>, userId?: string) {
    const where = body.where || ({} as StoryFilterDto);
    const rows = await this.ds.getRepository(GradedStoryEntity).find({
      where: {
        status: 'PUBLISHED',
        isDeleted: false,
        ...(where.language ? { language: where.language } : {}),
        ...(where.level ? { level: where.level } : {}),
      },
      order: { level: 'ASC', createdAt: 'ASC' },
    });
    const known = await this.knownItems(
      userId,
      rows.flatMap(row => row.itemIds),
    );
    const done = userId
      ? await this.ds.getRepository(UserStoryProgressEntity).findBy({ userId })
      : [];
    const doneIds = new Set(done.map(row => row.storyId));
    let cards = rows.map(row => this.card(row, known, doneIds.has(row.id), userId));
    if (where.fit)
      cards = cards.filter(card => card.knownPercent === null || card.knownPercent >= FIT_PERCENT);
    const skip = Number(body.skip) || 0;
    return { data: cards.slice(skip, skip + (Number(body.take) || 20)), total: cards.length };
  }

  private async published(id: string): Promise<GradedStoryEntity> {
    const row = await this.ds
      .getRepository(GradedStoryEntity)
      .findOneBy({ id, status: 'PUBLISHED', isDeleted: false });
    if (!row) throw new NotFoundException('Không tìm thấy truyện');
    return row;
  }

  private questions(row: GradedStoryEntity) {
    return row.questions.map(item => ({
      question: item.question || item.prompt,
      kind: item.kind || 'COMPREHENSION',
      explanation: item.explanation || undefined,
      options: item.options.map((option: any, i: number) => ({ key: KEYS[i], text: option.text })),
      correctKey: KEYS[item.options.findIndex((option: any) => option.correct)],
    }));
  }

  async detail(id: string, userId?: string) {
    const row = await this.published(id);
    const known = await this.knownItems(userId, row.itemIds);
    const done =
      userId &&
      (await this.ds.getRepository(UserStoryProgressEntity).existsBy({ userId, storyId: id }));
    const items = await this.lexicon.byIds(row.itemIds);
    return {
      ...this.card(row, known, Boolean(done), userId),
      credit: row.credit || undefined,
      license: row.license || undefined,
      sourceUrl: row.sourceUrl || undefined,
      pages: row.pages.map(page => ({
        imageUrl: page.imageUrl || undefined,
        sentences: page.sentences.map((sentence: any) => ({
          ...sentence,
          lang: row.language,
          reading:
            sentence.reading || (row.language === 'zh-Hans' ? toPinyin(sentence.text) : undefined),
          ttsText: sentence.text,
        })),
      })),
      questions: this.questions(row),
      newWords: row.itemIds
        .filter(itemId => items.has(itemId) && !known.has(itemId))
        .map(itemId => this.lexicon.toItem(items.get(itemId))),
    };
  }

  @DefTransaction()
  async complete(user: UserDto, id: string, dto: CompleteStoryDto) {
    const row = await this.published(id);
    const questions = this.questions(row);
    const correct = questions.filter(
      (question, i) => dto.answers[i] === question.correctKey,
    ).length;
    const repo = this.ds.getRepository(UserStoryProgressEntity);
    const old = await repo.findOneBy({ userId: user.id, storyId: id });
    await repo.upsert(
      {
        userId: user.id,
        storyId: id,
        bestCorrect: Math.max(old?.bestCorrect || 0, correct),
        timesCompleted: (old?.timesCompleted || 0) + 1,
        completedAt: new Date(),
      },
      ['userId', 'storyId'],
    );
    const known = await this.knownItems(user.id, row.itemIds);
    const items = await this.lexicon.byIds(row.itemIds);
    const fresh = row.itemIds.filter(itemId => items.has(itemId) && !known.has(itemId));
    await this.memory.addItems(user.id, fresh, ['RECOGNITION']);
    const { xp } = await this.engagement.study(user.id, {
      xp: old ? 5 : 15,
      reason: 'LESSON',
      sourceType: 'graded_story',
      sourceId: id,
      lessons: old ? 0 : 1,
      minutes: Math.max(1, Math.min(60, Math.round((dto.durationMs || 0) / 60000))),
      questions: questions.length,
      quests: { LESSONS: old ? 0 : 1 },
    });
    return { xp, correct, total: questions.length, addedItems: fresh.length };
  }

  /** Báo lỗi một câu: lưu báo cáo và đưa câu vào hàng chờ duyệt, gộp các báo cáo của cùng một câu. */
  @DefTransaction()
  async report(user: UserDto, exerciseId: string, dto: ReportExerciseDto) {
    await this.ds.getRepository(ContentReportEntity).insert({
      userId: user.id,
      exerciseId,
      reason: dto.reason,
      note: dto.note,
      answer: dto.answer as any,
      sessionId: dto.sessionId,
      createdBy: user.id,
    });
    const [exercise] = await this.ds.getRepository(ExerciseEntity).find({
      where: { id: In([exerciseId]), isDeleted: false },
    });
    if (!exercise) return { received: true };
    const reviews = this.ds.getRepository(ContentReviewEntity);
    const open = await reviews.existsBy({ targetId: exerciseId, status: 'REPORTED' });
    if (!open) {
      const [place] = await this.ds.query(
        `SELECT u.name AS unit, l.name AS lesson FROM learn_lessons l JOIN learn_units u ON u.id = l."unitId" WHERE l.id = $1`,
        [exercise.lessonId],
      );
      await reviews.insert({
        targetType: 'exercise',
        targetId: exerciseId,
        courseId: exercise.courseId,
        title: String(
          exercise.payload.prompt ||
            exercise.payload.title ||
            exercise.payload.char ||
            exercise.type,
        ).slice(0, 500),
        location: place ? `${place.unit} · ${place.lesson}` : undefined,
        exerciseType: exercise.type,
        source: 'LEARNER',
        status: 'REPORTED',
        submittedById: user.id,
      });
    }
    return { received: true };
  }
}
