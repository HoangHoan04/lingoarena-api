import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, IsNull, MoreThan } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import {
  AnswerEventEntity,
  LearnSessionEntity,
  UserCourseEntity,
  UserErrorItemEntity,
  UserLessonProgressEntity,
  UserUnitProgressEntity,
} from '~/entities';
import {
  answerText,
  correctAnswerText,
  Exercise,
  gradeAnswer,
  LISTENING_TYPES,
  shuffleExercise,
  SPEAKING_TYPES,
} from '../../exercise/core';
import {
  EngagementService,
  LeagueService,
  QuestService,
  WalletService,
} from '../../engagement/service';
import { LexiconService } from '../../lexicon/service';
import {
  cardTypeOf,
  MemoryService,
  RatingCode,
  ratingFromAnswer,
  RATINGS,
} from '../../memory/service';
import { PlatformService } from '../../platform/service';
import { AnswerEventDto, CompleteSessionDto, StartSessionV2Dto } from '../dto';
import { JUMP_TEST, PathService, UNIT_TEST } from './path.service';
import { AUTO_TYPES, isHidden, itemExercise, sample, score, SKILL_OF } from './session.rules';
import { SnapshotService } from './snapshot.service';
import { CourseSnapshot, unitsOf } from './snapshot.types';

const RESUME_MS = 24 * 3600000;
const REPLAY_XP_RATE = 0.5;
const UNIT_GEMS = 10;
const ERROR_TYPE: Record<string, string> = {
  VOCABULARY: 'VOCABULARY',
  GRAMMAR: 'GRAMMAR',
  LISTENING: 'COMPREHENSION',
  READING: 'COMPREHENSION',
  SPEAKING: 'PRONUNCIATION',
  WRITING: 'SPELLING',
};

type Draft = Pick<LearnSessionEntity, 'type' | 'title' | 'exercises'> &
  Partial<Pick<LearnSessionEntity, 'courseId' | 'unitId' | 'lessonId'>>;

@Injectable()
export class SessionService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly paths: PathService,
    private readonly snapshots: SnapshotService,
    private readonly platform: PlatformService,
    private readonly memory: MemoryService,
    private readonly lexicon: LexiconService,
    private readonly engagement: EngagementService,
    private readonly wallet: WalletService,
    private readonly quests: QuestService,
    private readonly league: LeagueService,
  ) {}

  private sessions() {
    return this.ds.getRepository(LearnSessionEntity);
  }

  private view(row: LearnSessionEntity, answeredIds: string[] = []) {
    const passPercent =
      row.type === 'UNIT_TEST'
        ? UNIT_TEST.passPercent
        : row.type === 'JUMP'
          ? JUMP_TEST.passPercent
          : undefined;
    return {
      id: row.id,
      type: row.type,
      courseId: row.courseId || undefined,
      lessonId: row.lessonId || undefined,
      unitId: row.unitId || undefined,
      title: row.title,
      passPercent,
      exercises: row.exercises,
      startedAt: row.createdAt,
      expiresAt: row.expiresAt,
      answeredIds,
    };
  }

  async owned(userId: string, id: string): Promise<LearnSessionEntity> {
    const row = await this.sessions().findOneBy({ id, userId });
    if (!row) throw new NotFoundException('Không tìm thấy phiên học');
    return row;
  }

  /** Câu của phiên, dùng cho chấm giọng nói, bài viết và AI giải thích. */
  async exerciseOf(userId: string, sessionId: string, exerciseId: string) {
    const session = await this.owned(userId, sessionId);
    const exercise = session.exercises.find(item => item.id === exerciseId) as Exercise;
    if (!exercise) throw new NotFoundException('Không tìm thấy câu này trong phiên học');
    return { session, exercise };
  }

  async saveGrade(sessionId: string, gradeId: string, grade: Record<string, any>) {
    await this.ds.query(`UPDATE learn_sessions SET grades = grades || $2::jsonb WHERE id = $1`, [
      sessionId,
      JSON.stringify({ [gradeId]: grade }),
    ]);
  }

  private async replaceHidden(
    exercises: Exercise[],
    snapshot: CourseSnapshot | null,
    hide: { listening: boolean; speaking: boolean },
  ): Promise<Exercise[]> {
    if (!exercises.some(item => isHidden(item.type, hide))) return exercises;
    const pool = await this.lexicon.byIds([
      ...exercises.flatMap(item => item.itemIds),
      ...(snapshot
        ? unitsOf(snapshot)
            .slice(0, 5)
            .flatMap(unit => unit.itemIds)
        : []),
    ]);
    const views = [...pool.values()].map(item => this.lexicon.toItem(item));
    return exercises
      .map(exercise => {
        if (!isHidden(exercise.type, hide)) return exercise;
        const item = views.find(view => view.id === exercise.itemIds[0]);
        return item ? itemExercise(item, views) : null;
      })
      .filter(Boolean);
  }

  private async lessonDraft(user: UserDto, lessonId: string) {
    const [row] = await this.ds.query('SELECT "unitId" FROM learn_lessons WHERE id = $1', [
      lessonId,
    ]);
    if (!row) throw new NotFoundException('Không tìm thấy bài học');
    const { snapshot, unit, courseId } = await this.paths.locateUnit(user.id, row.unitId);
    const lesson = unit.lessons.find(item => item.id === lessonId);
    if (!lesson) throw new NotFoundException('Không tìm thấy bài học');
    const units = this.paths.pathUnits(snapshot, await this.paths.progress(user.id, courseId));
    const state = units.flatMap(item => item.lessons).find(item => item.id === lessonId);
    if (state.status === 'LOCKED') {
      throw new BusinessException('Bạn cần học xong bài trước', -1, { code: 'LESSON_LOCKED' });
    }
    const draft: Draft = {
      type: 'LESSON',
      courseId,
      unitId: unit.id,
      lessonId,
      title: lesson.title,
      exercises: lesson.exercises,
    };
    return { draft, snapshot };
  }

  private async testDraft(user: UserDto, type: 'UNIT_TEST' | 'JUMP', unitId: string) {
    const { snapshot, unit, courseId } = await this.paths.locateUnit(user.id, unitId);
    const units = this.paths.pathUnits(snapshot, await this.paths.progress(user.id, courseId));
    const status = units.find(item => item.id === unitId).status;
    let source = [unit];
    if (type === 'JUMP') {
      if (status !== 'LOCKED') throw new BusinessException('Đơn vị này đã mở');
      const pending = new Set(
        units.filter(item => item.status !== 'COMPLETED').map(item => item.id),
      );
      const all = unitsOf(snapshot);
      source = all
        .slice(
          0,
          all.findIndex(item => item.id === unitId),
        )
        .filter(item => pending.has(item.id));
    } else if (status === 'LOCKED') {
      throw new BusinessException('Đơn vị này chưa mở', -1, { code: 'LESSON_LOCKED' });
    }
    const count = type === 'JUMP' ? JUMP_TEST.questionCount : UNIT_TEST.questionCount;
    // Chia đều câu cho các đơn vị rồi mới bù cho đủ số.
    const perUnit = Math.ceil(count / source.length);
    const pools = source.map(item =>
      item.lessons.flatMap(lesson => lesson.exercises).filter(ex => AUTO_TYPES.includes(ex.type)),
    );
    const picked = pools.flatMap(pool => sample(pool, perUnit)).slice(0, count);
    const rest = pools.flat().filter(ex => !picked.includes(ex));
    picked.push(...sample(rest, count - picked.length));
    const draft: Draft = {
      type,
      courseId,
      unitId,
      title: type === 'JUMP' ? `Thi vượt tới: ${unit.title}` : `Kiểm tra: ${unit.title}`,
      exercises: picked,
    };
    return { draft, snapshot };
  }

  /** Phiên theo mục kiến thức: ưu tiên câu soạn sẵn của khóa, thiếu thì sinh câu chọn nghĩa. */
  private async itemsDraft(user: UserDto, type: 'REVIEW' | 'ITEMS', dto: StartSessionV2Dto) {
    const active = await this.paths.activeCourse(user.id);
    const version = active && (await this.snapshots.versionFor(active.courseId, user.id));
    const snapshot = version ? await this.snapshots.load(version.id) : null;
    let itemIds = dto.itemIds || [];
    if (type === 'REVIEW') {
      const cards = await this.memory.due(user.id, { limit: 50 });
      itemIds = [...new Set(cards.map(card => card.item.id))].slice(0, dto.limit || 20);
      if (!itemIds.length)
        throw new BusinessException('Chưa có thẻ nào đến hạn', -1, { code: 'NOTHING_DUE' });
    }
    if (!itemIds.length) throw new BusinessException('Chưa chọn mục nào');
    const items = await this.lexicon.byIds(itemIds);
    const progress = active ? await this.paths.progress(user.id, active.courseId) : null;
    const studied = snapshot
      ? unitsOf(snapshot)
          .flatMap(unit => unit.lessons)
          .filter(lesson => progress.lessons.get(lesson.id)?.completedAt)
          .flatMap(lesson => lesson.exercises)
          .filter(ex => AUTO_TYPES.includes(ex.type))
      : [];
    const extra = await this.ds.query(
      `SELECT id FROM learning_items WHERE language = ANY($1) AND kind IN ('word', 'char')
         AND "isDeleted" = false AND "ownerUserId" IS NULL ORDER BY random() LIMIT 40`,
      [[...new Set([...items.values()].map(item => item.language))]],
    );
    const pool = await this.lexicon.byIds([...itemIds, ...extra.map((row: any) => row.id)]);
    const views = [...pool.values()].map(item => this.lexicon.toItem(item));
    const used = new Set<string>();
    const exercises: Exercise[] = [];
    for (const id of itemIds) {
      const item = items.get(id);
      if (!item || (item.ownerUserId && item.ownerUserId !== user.id)) continue;
      const ready = studied.filter(ex => ex.itemIds.includes(id) && !used.has(ex.id));
      const exercise = sample(ready, 1)[0] || itemExercise(this.lexicon.toItem(item), views);
      if (!exercise) continue;
      used.add(exercise.id);
      exercises.push(exercise);
    }
    const draft: Draft = {
      type,
      courseId: snapshot ? active.courseId : undefined,
      title: type === 'REVIEW' ? 'Ôn tập' : 'Luyện mục đã chọn',
      exercises,
    };
    return { draft, snapshot };
  }

  @DefTransaction()
  async start(user: UserDto, dto: StartSessionV2Dto) {
    await this.platform.requireFlag('learning_path', user);
    const { learning } = await this.platform.userSettings(user.id);
    const hide = {
      listening: dto.hideListening ?? !learning.listeningEnabled,
      speaking: dto.hideSpeaking ?? !learning.speakingEnabled,
    };
    if (dto.type === 'LESSON') {
      if (!dto.lessonId) throw new BusinessException('Thiếu bài học');
      const open = await this.sessions().findOne({
        where: {
          userId: user.id,
          lessonId: dto.lessonId,
          type: 'LESSON',
          completedAt: IsNull(),
          expiresAt: MoreThan(new Date()),
        },
        order: { createdAt: 'DESC' },
      });
      const fits = open && !open.exercises.some(item => isHidden(item.type, hide));
      if (fits) return this.get(user.id, open.id);
    }
    const { draft, snapshot } =
      dto.type === 'LESSON'
        ? await this.lessonDraft(user, dto.lessonId)
        : dto.type === 'UNIT_TEST' || dto.type === 'JUMP'
          ? await this.testDraft(user, dto.type, this.required(dto.unitId))
          : await this.itemsDraft(user, dto.type as 'REVIEW' | 'ITEMS', dto);
    const visible = await this.replaceHidden(draft.exercises as Exercise[], snapshot, hide);
    if (!visible.length) throw new BusinessException('Chưa có câu nào phù hợp để luyện');
    const row = await this.sessions().save(
      this.sessions().create({
        ...draft,
        userId: user.id,
        exercises: visible.map(exercise => shuffleExercise(exercise)),
        expiresAt: new Date(Date.now() + RESUME_MS),
        createdBy: user.id,
      }),
    );
    return this.view(row);
  }

  private required(id?: string): string {
    if (!id) throw new BusinessException('Thiếu đơn vị');
    return id;
  }

  async get(userId: string, id: string) {
    const row = await this.owned(userId, id);
    if (!row.completedAt && row.expiresAt < new Date()) {
      throw new BusinessException('Bài học dở đã quá 24 giờ, hãy bắt đầu lại', -1, {
        code: 'SESSION_EXPIRED',
      });
    }
    const answered = await this.ds.query(
      'SELECT DISTINCT "exerciseId" FROM answer_events WHERE "sessionId" = $1 AND attempt = 1',
      [id],
    );
    return this.view(
      row,
      answered.map((item: any) => item.exerciseId),
    );
  }

  async record(userId: string, id: string, events: AnswerEventDto[]) {
    const session = await this.owned(userId, id);
    if (session.completedAt) return { accepted: 0, duplicated: events.length };
    const byId = new Map(session.exercises.map(item => [item.id, item as Exercise]));
    const rows = events
      .filter(event => byId.has(event.exerciseId))
      .map(event => {
        const exercise = byId.get(event.exerciseId);
        const external = event.answer.gradeId ? session.grades[event.answer.gradeId] : null;
        const grade = gradeAnswer(
          exercise,
          event.answer,
          external?.exerciseId === exercise.id ? external : null,
        );
        return {
          userId,
          sessionId: id,
          exerciseId: exercise.id,
          clientId: event.clientId,
          exerciseType: exercise.type,
          itemIds: exercise.itemIds,
          answer: event.answer as Record<string, any>,
          answerText: answerText(exercise, event.answer)?.slice(0, 500),
          correct: grade.correct,
          isSkipped: Boolean(grade.skipped),
          durationMs: Math.min(event.durationMs || 0, 600000),
          hintUsed: Boolean(event.hintUsed),
          attempt: event.attempt || 1,
          createdBy: userId,
        };
      });
    if (!rows.length) return { accepted: 0, duplicated: 0 };
    const inserted = await this.ds
      .getRepository(AnswerEventEntity)
      .createQueryBuilder()
      .insert()
      .values(rows as any)
      .orIgnore()
      .returning('id')
      .execute();
    const accepted = inserted.raw.length;
    return { accepted, duplicated: rows.length - accepted };
  }

  /** Lần trả lời đầu tiên của từng câu. */
  private async firstAnswers(sessionId: string): Promise<Map<string, AnswerEventEntity>> {
    const rows = await this.ds
      .getRepository(AnswerEventEntity)
      .find({ where: { sessionId }, order: { attempt: 'ASC', createdAt: 'ASC' } });
    const first = new Map<string, AnswerEventEntity>();
    for (const row of rows) if (!first.has(row.exerciseId)) first.set(row.exerciseId, row);
    return first;
  }

  @DefTransaction()
  async complete(user: UserDto, id: string, dto: CompleteSessionDto) {
    const userId = user.id;
    await this.ds.query(
      'SELECT id FROM learn_sessions WHERE id = $1 AND "userId" = $2 FOR UPDATE',
      [id, userId],
    );
    const session = await this.owned(userId, id);
    if (session.result) return session.result;
    if (dto.events?.length) await this.record(userId, id, dto.events);
    const answers = await this.firstAnswers(id);
    const missing = session.exercises.filter(item => !answers.has(item.id)).length;
    if (missing) {
      throw new BusinessException(`Còn ${missing} câu chưa làm`, -1, {
        code: 'SESSION_INCOMPLETE',
        missing,
      });
    }

    const rows = session.exercises.map(item => {
      const event = answers.get(item.id);
      return {
        exercise: item as Exercise,
        event,
        type: item.type,
        correct: event.correct,
        skipped: event.isSkipped,
      };
    });
    const { correct, total, accuracy } = score(rows);
    const passed =
      session.type === 'UNIT_TEST'
        ? accuracy >= UNIT_TEST.passPercent
        : session.type === 'JUMP'
          ? accuracy >= JUMP_TEST.passPercent
          : undefined;

    const newItems = await this.updateMemory(userId, rows);
    await this.saveMistakes(userId, id, rows);
    const course = await this.applyCourse(userId, session, accuracy, passed);

    const answered = rows.filter(row => !row.skipped);
    const finishedLesson = session.type === 'LESSON' && total > 0;
    const baseXp = total === 0 ? 0 : this.baseXp(session, course, passed);
    const durationMs = Math.min(dto.durationMs, 3 * 3600000);
    const study = await this.engagement.study(userId, {
      xp: baseXp,
      reason: session.type === 'REVIEW' ? 'REVIEW' : 'LESSON',
      sourceType: 'learn_session',
      sourceId: id,
      lessons: finishedLesson ? 1 : 0,
      minutes: Math.max(1, Math.round(durationMs / 60000)),
      questions: total,
      reviewed: session.type === 'REVIEW' ? total : 0,
      quests: {
        LESSONS: finishedLesson ? 1 : 0,
        ACCURACY_90: total >= 5 && accuracy >= 90 ? 1 : 0,
        LISTENING: answered.filter(row => LISTENING_TYPES.includes(row.type)).length,
        SPEAKING: answered.filter(row => SPEAKING_TYPES.includes(row.type)).length,
        REVIEW_CARDS: session.type === 'REVIEW' ? total : 0,
      },
    });
    const gems = await this.rewardGems(user, session, course, passed, study.gems);
    const league = await this.league.summary(user);
    const result = {
      sessionId: id,
      type: session.type,
      xp: study.xp,
      bonusXp: study.bonusXp,
      accuracy,
      durationMs,
      correctCount: correct,
      total,
      passed,
      unlockedUnitId: course?.unlockedUnitId,
      unitCompleted: course?.unitCompleted,
      remainingLessonsInUnit: course?.remaining,
      newItems,
      mistakes: rows
        .filter(row => !row.correct && !row.skipped)
        .map(row => ({ exerciseId: row.exercise.id, itemIds: row.exercise.itemIds })),
      dailyGoal: study.dailyGoal,
      streak: {
        current: study.stats.currentStreakDays,
        increased: study.streakIncreased,
        freezes: study.stats.freezeCredits,
        week: await this.engagement.week(userId),
      },
      quests: await this.quests.daily(userId, study.completedQuests),
      badges: study.badges,
      gems,
      league: league?.joined ? { rank: league.rank, xp: league.xp } : undefined,
    };
    await this.sessions().update(id, { result: result as any, completedAt: new Date() });
    await this.platform.track(
      [{ name: 'lesson_completed', props: { type: session.type, courseId: session.courseId } }],
      userId,
    );
    return result;
  }

  private baseXp(
    session: LearnSessionEntity,
    course: CourseEffect | null,
    passed?: boolean,
  ): number {
    if (session.type === 'LESSON') {
      return course.isReplay ? Math.ceil(course.xpReward * REPLAY_XP_RATE) : course.xpReward;
    }
    if (session.type === 'UNIT_TEST' || session.type === 'JUMP') {
      return passed && !course.isReplay ? UNIT_TEST.xp : 5;
    }
    return session.type === 'REVIEW' ? 10 : 5;
  }

  private async rewardGems(
    user: UserDto,
    session: LearnSessionEntity,
    course: CourseEffect | null,
    passed: boolean | undefined,
    already: number,
  ) {
    let earned = already;
    let { gems: balance } = await this.wallet.ensure(user.id);
    if (course?.unitCompleted && session.type !== 'JUMP') {
      const paid = await this.wallet.add(user.id, UNIT_GEMS, 'UNIT', session.unitId);
      balance = paid.balance;
      if (paid.applied) earned += UNIT_GEMS;
      const { privacy } = await this.platform.userSettings(user.id);
      if (paid.applied && privacy.shareActivity) {
        await this.engagement.shareActivity(user.id, 'UNIT_COMPLETED', { title: course.unitTitle });
      }
    }
    if (session.type === 'UNIT_TEST' && passed) {
      const paid = await this.wallet.add(user.id, UNIT_TEST.gems, 'UNIT_TEST', session.unitId);
      balance = paid.balance;
      if (paid.applied) earned += UNIT_TEST.gems;
    }
    return { earned, balance };
  }

  private async updateMemory(
    userId: string,
    rows: { exercise: Exercise; event: AnswerEventEntity; correct: boolean; skipped?: boolean }[],
  ) {
    const ratings = new Map<
      string,
      { itemId: string; cardType: string; rating: RatingCode; ms: number }
    >();
    for (const { exercise, event, correct, skipped } of rows) {
      if (skipped) continue;
      const cardType = cardTypeOf(exercise.type);
      let rating = ratingFromAnswer({
        type: exercise.type,
        correct,
        hintUsed: event.hintUsed,
        durationMs: event.durationMs,
      });
      // Một câu gồm nhiều mục (ghép cặp, truyện): sai câu chưa chắc quên hết mọi mục.
      if (rating === 'AGAIN' && exercise.itemIds.length > 2) rating = 'HARD';
      for (const itemId of exercise.itemIds) {
        const key = `${itemId}:${cardType}`;
        const known = ratings.get(key);
        if (!known || RATINGS.indexOf(rating) < RATINGS.indexOf(known.rating)) {
          ratings.set(key, { itemId, cardType, rating, ms: event.durationMs });
        }
      }
    }
    const ids = [...new Set([...ratings.values()].map(row => row.itemId))];
    const items = await this.lexicon.byIds(ids);
    const known = ids.length
      ? await this.ds.query(
          'SELECT DISTINCT "itemId" FROM memory_cards WHERE "userId" = $1 AND "itemId" = ANY($2::uuid[]) AND reps > 0',
          [userId, ids],
        )
      : [];
    const knownIds = new Set(known.map((row: any) => row.itemId));
    for (const row of ratings.values()) {
      if (!items.has(row.itemId)) continue;
      await this.memory.rate({
        userId,
        itemId: row.itemId,
        cardType: row.cardType,
        rating: row.rating,
        durationMs: row.ms,
        source: 'lesson',
      });
    }
    return ids
      .filter(id => items.has(id) && !knownIds.has(id))
      .map(id => {
        const item = this.lexicon.toItem(items.get(id));
        return { itemId: id, text: item.text, reading: item.reading, meaningVi: item.meaningVi };
      });
  }

  private async saveMistakes(
    userId: string,
    sessionId: string,
    rows: { exercise: Exercise; event: AnswerEventEntity; correct: boolean; skipped?: boolean }[],
  ) {
    const repo = this.ds.getRepository(UserErrorItemEntity);
    for (const { exercise, event, correct, skipped } of rows) {
      if (correct || skipped) continue;
      const description = questionText(exercise);
      if (!description) continue;
      const existing = await repo.findOneBy({
        userId,
        sourceType: 'exercise',
        description,
        isResolved: false,
        isDeleted: false,
      });
      if (existing) {
        existing.occurrenceCount += 1;
        existing.lastOccurredAt = new Date();
        existing.wrongText = event.answerText || existing.wrongText;
        existing.correctDays = [];
        await repo.save(existing);
        continue;
      }
      await repo.insert({
        userId,
        errorType: ERROR_TYPE[SKILL_OF[exercise.type]] || 'VOCABULARY',
        sourceType: 'exercise',
        sourceId: sessionId,
        description,
        wrongText: event.answerText,
        correctedText: correctAnswerText(exercise),
        createdBy: userId,
      });
    }
  }

  /** Cập nhật tiến độ trên đường học. */
  private async applyCourse(
    userId: string,
    session: LearnSessionEntity,
    accuracy: number,
    passed?: boolean,
  ): Promise<CourseEffect | null> {
    const { courseId, unitId, lessonId, type } = session;
    if (courseId) {
      await this.ds
        .getRepository(UserCourseEntity)
        .update({ userId, courseId }, { lastStudiedAt: new Date() });
    }
    if (!unitId) return null;
    const { snapshot, unit } = await this.paths.locateUnit(userId, unitId);
    const before = await this.paths.progress(userId, courseId);
    const wasDone =
      this.paths.pathUnits(snapshot, before).find(item => item.id === unitId).status ===
      'COMPLETED';
    const units = this.ds.getRepository(UserUnitProgressEntity);
    const now = new Date();
    let isReplay = false;

    if (type === 'LESSON') {
      const old = before.lessons.get(lessonId);
      isReplay = Boolean(old?.timesCompleted);
      await this.ds.getRepository(UserLessonProgressEntity).upsert(
        {
          userId,
          courseId,
          lessonId,
          bestAccuracy: Math.max(old?.bestAccuracy || 0, accuracy),
          timesCompleted: (old?.timesCompleted || 0) + 1,
          completedAt: old?.completedAt || now,
        },
        ['userId', 'lessonId'],
      );
    } else if (type === 'UNIT_TEST') {
      isReplay = Boolean(before.units.get(unitId)?.lastTest?.passed);
      await units.upsert(
        {
          userId,
          courseId,
          unitId,
          lastTest: { accuracy, passed: Boolean(passed), at: now.toISOString() },
          ...(passed ? { completedAt: before.units.get(unitId)?.completedAt || now } : {}),
        },
        ['userId', 'unitId'],
      );
    } else if (type === 'JUMP' && passed) {
      await this.paths.skipBefore(userId, courseId, snapshot, unitId);
    }

    const after = this.paths.pathUnits(snapshot, await this.paths.progress(userId, courseId));
    const own = after.find(item => item.id === unitId);
    const unitCompleted = !wasDone && own.status === 'COMPLETED';
    if (unitCompleted && type === 'LESSON') {
      await units.upsert({ userId, courseId, unitId, completedAt: now }, ['userId', 'unitId']);
    }
    const active = after.find(item => item.status === 'ACTIVE');
    return {
      isReplay,
      xpReward: unit.lessons.find(item => item.id === lessonId)?.xpReward ?? 10,
      unitTitle: unit.title,
      unitCompleted: type === 'JUMP' ? undefined : unitCompleted,
      unlockedUnitId: unitCompleted || (type === 'JUMP' && passed) ? active?.id : undefined,
      remaining: own.lessons.filter(item => item.status !== 'COMPLETED').length,
    };
  }

  async recap(userId: string, id: string) {
    const session = await this.owned(userId, id);
    const answers = await this.firstAnswers(id);
    return session.exercises.map(item => {
      const exercise = item as Exercise;
      const event = answers.get(exercise.id);
      const { prompt } = exercise.payload;
      const grade = event?.answer?.gradeId ? session.grades[event.answer.gradeId] : null;
      return {
        exerciseId: exercise.id,
        type: exercise.type,
        question: questionText(exercise),
        translation: prompt?.translation,
        correctAnswer: correctAnswerText(exercise),
        yourAnswer: event?.answerText || grade?.transcript || undefined,
        correct: Boolean(event?.correct),
        score: grade?.score,
        audioUrl: prompt?.audioUrl,
        ttsText: prompt?.ttsText,
        lang: prompt?.lang,
      };
    });
  }
}

type CourseEffect = {
  isReplay: boolean;
  xpReward: number;
  unitTitle: string;
  unitCompleted?: boolean;
  unlockedUnitId?: string;
  remaining: number;
};

export function questionText(exercise: Exercise): string {
  const { payload } = exercise;
  if (exercise.type === 'E12' && payload.dialogue?.length) {
    return payload.dialogue.map((line: any) => line.text).join(' / ');
  }
  return String(payload.prompt?.text || payload.title || '');
}
