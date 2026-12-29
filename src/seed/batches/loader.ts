import { createHash } from 'crypto';
import { DataSource, In, ObjectLiteral, Repository } from 'typeorm';
import { runInTransaction } from 'typeorm-transactional';
import { enumData } from '../../common/enums/base.enum';
import {
  AssessmentEntity,
  AssessmentItemEntity,
  AssessmentSectionEntity,
  ContentBatchEntity,
  ExamStructureEntity,
  ExamTypeEntity,
  ExerciseEntity,
  GradedStoryEntity,
  GrammarStructureEntity,
  GrammarTopicEntity,
  LearnCourseEntity,
  LearnLessonEntity,
  LearnSectionEntity,
  LearnUnitEntity,
  QuestionEntity,
  QuestionGroupEntity,
  QuestionOptionEntity,
  VocabularyDeckEntity,
  VocabularyDeckItemEntity,
  VocabularyEntity,
} from '../../entities';
import { LexiconService } from '../../modules/lexicon/service';
import { PublishService } from '../../modules/studio/service';
import { normalizeHeadword } from '../../modules/vocabulary/helpers/vocab.helper';
import { importUnitItems, seedUnit, SeedServices } from '../content/seed-unit';
import { SeedUnit } from '../content/types';
import {
  ContentBatch,
  DeckRow,
  ExamBatch,
  ExamRow,
  GrammarRow,
  StoryRow,
  UnitBatch,
  VocabularyRow,
} from './types';

/** Người sửa cuối là chính lệnh nạp: dòng còn dấu này thì được phép cập nhật khi lô đổi. */
export const BATCH_ACTOR = 'content-batch';
const PAUSE_MS = 100;
const CHUNK = { vocabulary: 200, deck: 20, grammar: 10, story: 10, unit: 1, exam: 1 };

export type LoadOptions = { publish: boolean; user: any; log: (line: string) => void };
type Services = SeedServices & { lexicon: LexiconService; publisher: PublishService };

const DIFFICULTY: Record<string, number> = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 5 };

const pause = () => new Promise(resolve => setTimeout(resolve, PAUSE_MS));
export const checksumOf = (batch: ContentBatch) =>
  createHash('sha256').update(JSON.stringify(batch)).digest('hex');

/** Bảng giữ mã lô của từng loại, bảng đầu là mục được đếm. */
const TABLES: Record<ContentBatch['kind'], any[]> = {
  vocabulary: [VocabularyEntity],
  deck: [VocabularyDeckEntity],
  grammar: [GrammarTopicEntity],
  story: [GradedStoryEntity],
  unit: [LearnUnitEntity],
  exam: [AssessmentEntity, QuestionGroupEntity, QuestionEntity],
};

export class BatchLoader {
  constructor(private readonly services: Services) {}

  private get ds(): DataSource {
    return this.services.ds;
  }

  private ledger() {
    return this.ds.getRepository(ContentBatchEntity);
  }

  /** Nạp một lô. Đứt giữa chừng thì lần chạy sau làm tiếp từ dòng `doneRows`. */
  async load(batch: ContentBatch, options: LoadOptions) {
    const checksum = checksumOf(batch);
    const old = await this.ledger().findOneBy({ code: batch.code });
    if (old?.status === 'DONE' && old.checksum === checksum) {
      options.log(`= ${batch.code}: đã nạp`);
      return;
    }
    const canResume = old && old.checksum === checksum && old.status !== 'REMOVED';
    const { code, kind, title, source, license } = batch;
    let row = await this.ledger().save({
      ...(old || {}),
      ...{ code, kind, title, source, license, checksum },
      totalRows: batch.items.length,
      doneRows: canResume ? old.doneRows : 0,
      skippedRows: canResume ? old.skippedRows : 0,
      status: 'RUNNING',
      error: null,
      finishedAt: null,
    });
    if (old?.status === 'REMOVED') await this.restore(batch);

    const size = CHUNK[kind];
    try {
      while (row.doneRows < batch.items.length) {
        const items = batch.items.slice(row.doneRows, row.doneRows + size);
        // Dữ liệu và số dòng đã xong cùng một giao dịch nên không bao giờ lệch nhau.
        row = await runInTransaction(async () => {
          const skipped = await this.chunk(batch, items, row.doneRows, options);
          return this.ledger().save({
            ...row,
            doneRows: row.doneRows + items.length,
            skippedRows: row.skippedRows + skipped,
          });
        });
        if (row.doneRows < batch.items.length) await pause();
      }
    } catch (error: any) {
      await this.ledger().update(
        { code },
        { status: 'FAILED', error: String(error?.message || error).slice(0, 2000) },
      );
      throw error;
    }
    await this.ledger().update({ code }, { status: 'DONE', finishedAt: new Date() });
    options.log(
      `+ ${code}: ${row.doneRows} mục${row.skippedRows ? `, bỏ qua ${row.skippedRows}` : ''}`,
    );
  }

  /** Gỡ một lô (xóa mềm). Tiến độ của người học giữ nguyên, nạp lại lô thì mục cũ sống lại. */
  async remove(code: string) {
    const row = await this.ledger().findOneBy({ code });
    if (!row) throw new Error(`Chưa từng nạp lô ${code}`);
    const affected = await runInTransaction(async () => {
      const counts: number[] = [];
      for (const table of TABLES[row.kind as ContentBatch['kind']]) {
        const result = await this.ds
          .getRepository(table)
          .update(
            { batchCode: code, isDeleted: false },
            { isDeleted: true, deletedAt: new Date(), deletedBy: BATCH_ACTOR },
          );
        counts.push(result.affected);
      }
      if (row.kind === 'story' || row.kind === 'unit') {
        await this.ds.query(
          `UPDATE content_reviews SET "isDeleted" = true WHERE status = 'PENDING' AND "isDeleted" = false
             AND "targetId" IN (
               SELECT id FROM graded_stories WHERE "batchCode" = $1
               UNION ALL
               SELECT e.id FROM exercises e JOIN learn_lessons l ON l.id = e."lessonId"
                 JOIN learn_units u ON u.id = l."unitId" WHERE u."batchCode" = $1)`,
          [code],
        );
      }
      await this.ledger().update({ code }, { status: 'REMOVED', doneRows: 0 });
      return counts[0];
    });
    return { affected, kind: row.kind };
  }

  private async restore(batch: ContentBatch) {
    for (const table of TABLES[batch.kind]) {
      await this.ds
        .getRepository(table)
        .update(
          { batchCode: batch.code, deletedBy: BATCH_ACTOR },
          { isDeleted: false, deletedAt: null, deletedBy: null },
        );
    }
  }

  private chunk(batch: ContentBatch, items: any[], offset: number, options: LoadOptions) {
    if (batch.kind === 'vocabulary') return this.vocabulary(batch, items);
    if (batch.kind === 'deck') return this.decks(batch, items);
    if (batch.kind === 'grammar') return this.grammar(batch, items, options);
    if (batch.kind === 'story') return this.stories(batch, items, options);
    if (batch.kind === 'exam') return this.exam(batch, items[0]);
    return this.unit(batch, items[0], offset, options);
  }

  private origin(batch: ContentBatch) {
    return {
      source: batch.source,
      license: batch.license,
      batchCode: batch.code,
      updatedBy: BATCH_ACTOR,
    };
  }

  /**
   * Quyết định cho một mục: tạo mới, cập nhật mục cũ của chính lô này, hoặc bỏ qua (`null`)
   * khi mục là của người khác, đã được quản trị viên sửa hay xóa.
   */
  private target<T extends ObjectLiteral>(repo: Repository<T>, rows: T[], code: string): T | null {
    const alive = rows.find(row => !row.isDeleted);
    if (alive) {
      return alive.batchCode === code && alive.updatedBy === BATCH_ACTOR ? alive : null;
    }
    const isRemovedByAdmin = rows.some(
      row => row.batchCode === code && row.deletedBy !== BATCH_ACTOR,
    );
    return isRemovedByAdmin ? null : repo.create({ createdBy: BATCH_ACTOR } as any as T);
  }

  private async vocabulary(batch: ContentBatch, items: VocabularyRow[]) {
    const repo = this.ds.getRepository(VocabularyEntity);
    const old = await repo.findBy({
      normalizedWord: In(items.map(item => normalizeHeadword(item.headword))),
    });
    const rows: VocabularyEntity[] = [];
    for (const { examples, collocations, ...item } of items) {
      const normalizedWord = normalizeHeadword(item.headword);
      const twins = old.filter(
        row => row.normalizedWord === normalizedWord && row.partOfSpeech === item.partOfSpeech,
      );
      const row = this.target(repo, twins, batch.code);
      if (!row) continue;
      rows.push(
        Object.assign(row, this.origin(batch), item, {
          normalizedWord,
          examplesJson: examples?.length ? examples : null,
          collocationsJson:
            collocations?.map((entry, sortOrder) => ({ ...entry, sortOrder })) || [],
        }),
      );
    }
    await repo.save(rows);
    return items.length - rows.length;
  }

  private async vocabularyIds(words: string[]) {
    const rows = await this.ds.getRepository(VocabularyEntity).find({
      where: { normalizedWord: In([...new Set(words.map(normalizeHeadword))]), isDeleted: false },
      order: { cefrLevel: 'ASC', createdAt: 'ASC', id: 'ASC' },
      select: { id: true, normalizedWord: true, partOfSpeech: true },
    });
    return rows;
  }

  private async decks(batch: ContentBatch, items: DeckRow[]) {
    const repo = this.ds.getRepository(VocabularyDeckEntity);
    const links = this.ds.getRepository(VocabularyDeckItemEntity);
    const old = await repo.findBy({ slug: In(items.map(item => item.slug)) });
    let skipped = 0;
    for (const { words, ...item } of items) {
      const row = this.target(
        repo,
        old.filter(deck => deck.slug === item.slug),
        batch.code,
      );
      if (!row) {
        skipped++;
        continue;
      }
      const found = await this.vocabularyIds(words.map(word => word[0]));
      const ids = words
        .map(
          ([word, pos]) =>
            found.find(
              entry =>
                entry.normalizedWord === normalizeHeadword(word) && entry.partOfSpeech === pos,
            )?.id,
        )
        .filter(Boolean);
      if (!ids.length) throw new Error(`Bộ ${item.slug} chưa có từ nào, hãy nạp từ vựng trước`);
      const deck = await repo.save(
        Object.assign(row, this.origin(batch), item, {
          ownerType: enumData.VOCAB_DECK_OWNER_TYPE.SYSTEM.code,
          visibility: enumData.VISIBILITY.PUBLIC.code,
          itemCount: ids.length,
        }),
      );
      await links.delete({ deckId: deck.id });
      await links.insert(
        ids.map((vocabularyId, sortOrder) => ({ deckId: deck.id, vocabularyId, sortOrder })),
      );
    }
    return skipped;
  }

  private async grammar(batch: ContentBatch, items: GrammarRow[], { publish }: LoadOptions) {
    const repo = this.ds.getRepository(GrammarTopicEntity);
    const structures = this.ds.getRepository(GrammarStructureEntity);
    const old = await repo.findBy({ slug: In(items.map(item => item.slug)) });
    let skipped = 0;
    for (const { structures: rows, ...item } of items) {
      const row = this.target(
        repo,
        old.filter(topic => topic.slug === item.slug),
        batch.code,
      );
      if (!row) {
        skipped++;
        continue;
      }
      const topic = await repo.save(Object.assign(row, this.origin(batch), item));
      const existing = await structures.findBy({ grammarTopicId: topic.id });
      for (const [sortOrder, { examples, ...body }] of rows.entries()) {
        const same = existing.find(entry => entry.title === body.title);
        if (same && (same.isDeleted || same.updatedBy !== BATCH_ACTOR)) continue;
        await structures.save(
          Object.assign(same || structures.create({ grammarTopicId: topic.id }), body, {
            sortOrder,
            examplesJson: examples.map((example, i) => ({ ...example, sortOrder: i })),
            updatedBy: BATCH_ACTOR,
            ...(publish ? { reviewStatus: 'APPROVED' as const, reviewedAt: new Date() } : {}),
          }),
        );
      }
    }
    return skipped;
  }

  private async stories(batch: ContentBatch, items: StoryRow[], options: LoadOptions) {
    const repo = this.ds.getRepository(GradedStoryEntity);
    const old = await repo.findBy({ title: In(items.map(item => item.title)), language: 'en' });
    let skipped = 0;
    for (const { words, ...item } of items) {
      const row = this.target(
        repo,
        old.filter(story => story.title === item.title),
        batch.code,
      );
      if (!row) {
        skipped++;
        continue;
      }
      const found = await this.vocabularyIds(words);
      const itemIds: string[] = [];
      for (const word of words) {
        const entry = found.find(one => one.normalizedWord === normalizeHeadword(word));
        if (entry) itemIds.push((await this.services.lexicon.itemOfVocabulary(entry.id)).id);
      }
      const story = await repo.save(
        Object.assign(row, this.origin(batch), item, { language: 'en', itemIds }),
      );
      if (options.publish) await repo.update({ id: story.id }, { status: 'PUBLISHED' });
      else if (story.status === 'DRAFT') {
        await this.services.builder.submit('story', story.id, options.user);
      }
    }
    return skipped;
  }

  /** Đơn vị đã có trong khóa (kể cả vừa sống lại sau khi gỡ) thì giữ nguyên, sửa ở trang soạn. */
  private async unit(batch: UnitBatch, unit: SeedUnit, offset: number, options: LoadOptions) {
    const { ds, builder } = this.services;
    const course = await ds
      .getRepository(LearnCourseEntity)
      .findOneBy({ slug: batch.course, isDeleted: false });
    if (!course) throw new Error(`Chưa có khóa ${batch.course}, hãy chạy yarn seed:content trước`);
    const units = ds.getRepository(LearnUnitEntity);
    if (await units.existsBy({ courseId: course.id, name: unit.name })) return 1;
    const sections = ds.getRepository(LearnSectionEntity);
    const where = { courseId: course.id, name: batch.section.name, isDeleted: false };
    const section =
      (await sections.findOneBy(where)) ||
      (await builder.saveSection(
        { ...batch.section, courseId: course.id, levelCode: batch.level },
        options.user,
      ));
    const seed = { toLang: course.toLang as 'en' };
    const { source, license, level } = batch;
    const origin = { source, license };
    await importUnitItems(this.services, seed, [unit], level, origin, options.user, {
      keepExisting: true,
    });
    const made = await seedUnit(this.services, seed, unit, section.id, options.user);
    await units.update({ id: made.unitId }, { ...this.origin(batch) });
    if (options.publish) {
      const lessons = await ds
        .getRepository(LearnLessonEntity)
        .find({ where: { unitId: made.unitId }, select: { id: true } });
      await ds
        .getRepository(ExerciseEntity)
        .update({ lessonId: In(lessons.map(lesson => lesson.id)) }, { status: 'APPROVED' });
    } else await builder.submit('unit', made.unitId, options.user);
    options.log(
      `  ${batch.code} ${offset + 1}/${batch.items.length}: ${unit.name}, ${made.count} câu`,
    );
    return 0;
  }

  /** Nút trong cây cấu trúc kỳ thi. Quản trị viên đã nhập thì dùng nút của họ, không ghi đè. */
  private async structure(
    examTypeId: string,
    parentId: string,
    row: Pick<ExamStructureEntity, 'code' | 'name' | 'nodeType'> & Partial<ExamStructureEntity>,
  ) {
    const repo = this.ds.getRepository(ExamStructureEntity);
    const old = await repo.findOneBy({ examTypeId, code: row.code, isDeleted: false });
    return old || repo.save(repo.create({ ...row, examTypeId, parentId, createdBy: BATCH_ACTOR }));
  }

  /** Một đề: cấu trúc phần thi, đoạn đọc, câu hỏi, rồi đề và danh sách câu. */
  private async exam(batch: ExamBatch, test: ExamRow) {
    const { ds } = this;
    const assessments = ds.getRepository(AssessmentEntity);
    const old = await assessments.findBy({ slug: test.slug });
    const row = this.target(assessments, old, batch.code);
    if (!row) return 1;
    const type = await ds
      .getRepository(ExamTypeEntity)
      .findOneBy({ code: batch.exam, isDeleted: false });
    if (!type) throw new Error(`Chưa có kỳ thi ${batch.exam}, hãy chạy migration trước`);
    const { SKILL, PART } = enumData.EXAM_NODE_TYPE;
    const examTypeId = type.id;
    const skill = await this.structure(examTypeId, null, { ...batch.skill, nodeType: SKILL.code });
    const parts = new Map<string, ExamStructureEntity>();
    for (const part of batch.parts) {
      const node = { ...part, nodeType: PART.code, sortOrder: part.partNumber };
      parts.set(part.code, await this.structure(examTypeId, skill.id, node));
    }

    const assessment = await assessments.save(
      Object.assign(row, this.origin(batch), {
        slug: test.slug,
        title: test.title,
        description: test.description,
        durationSeconds: test.durationSeconds,
        examTypeId,
        examStructureId: skill.id,
        assessmentType: enumData.ASSESSMENT_TYPE.SECTION_TEST.code,
      }),
    );
    const sections = ds.getRepository(AssessmentSectionEntity);
    const section =
      (await sections.findOneBy({ assessmentId: assessment.id, isDeleted: false })) ||
      (await sections.save(
        sections.create({
          assessmentId: assessment.id,
          examStructureId: skill.id,
          title: batch.skill.name,
          durationSeconds: test.durationSeconds,
          createdBy: BATCH_ACTOR,
        }),
      ));

    const questions = ds.getRepository(QuestionEntity);
    const options = ds.getRepository(QuestionOptionEntity);
    const groups = ds.getRepository(QuestionGroupEntity);
    const items = ds.getRepository(AssessmentItemEntity);
    const known = (await questions.find({ where: { batchCode: batch.code } })).filter(
      question => question.metaJson?.test === test.slug,
    );
    let number = 0;
    for (const group of test.groups) {
      const common = {
        ...this.origin(batch),
        examTypeId,
        examStructureId: parts.get(group.part).id,
        cefrLevel: group.cefrLevel,
      };
      const { instructions } = batch.parts.find(part => part.code === group.part);
      const mates = group.questions.map((_, i) =>
        known.find(question => question.metaJson.number === number + i + 1),
      );
      let questionGroupId = mates.find(mate => mate?.questionGroupId)?.questionGroupId;
      if (group.passage) {
        const same = questionGroupId ? await groups.findOneBy({ id: questionGroupId }) : null;
        if (!same || (!same.isDeleted && same.updatedBy === BATCH_ACTOR)) {
          const saved = await groups.save(
            Object.assign(same || groups.create({ createdBy: BATCH_ACTOR }), common, {
              stimulusType: enumData.STIMULUS_TYPE.PASSAGE.code,
              title: group.title,
              summaryVi: group.summaryVi,
              passageText: group.passage,
              instructions,
              wordCount: group.passage.split(/\s+/).filter(word => /\w/.test(word)).length,
              recommendedTimeMin: Math.ceil(
                (test.durationSeconds / 60 / batch.skill.questionCount) * group.questions.length,
              ),
            }),
          );
          questionGroupId = saved.id;
        }
      }
      for (const [i, item] of group.questions.entries()) {
        number++;
        const mate = mates[i];
        if (mate && (mate.isDeleted || mate.updatedBy !== BATCH_ACTOR)) continue;
        const keys = item.options.map((_, index) => String.fromCharCode(65 + index));
        const question = await questions.save(
          Object.assign(mate || questions.create({ createdBy: BATCH_ACTOR }), common, {
            questionGroupId: group.passage ? questionGroupId : null,
            questionType: enumData.QUESTION_TYPE_CODE.SINGLE_CHOICE.code,
            questionNumber: number,
            difficultyLevel: DIFFICULTY[group.cefrLevel] || 3,
            prompt: item.prompt,
            instructions: group.passage ? null : instructions,
            explanation: item.explanation,
            correctAnswerJson: { optionKey: keys[item.answer] },
            metaJson: { test: test.slug, number },
          }),
        );
        const existing = mate ? await options.findBy({ questionId: question.id }) : [];
        await options.save(
          item.options.map((content, index) =>
            Object.assign(
              existing.find(option => option.optionKey === keys[index]) ||
                options.create({ questionId: question.id, optionKey: keys[index] }),
              { content, isCorrect: index === item.answer, sortOrder: index },
            ),
          ),
        );
        if (!mate) {
          await items.insert({
            assessmentSectionId: section.id,
            questionId: question.id,
            points: 1,
            sortOrder: number,
          });
        }
      }
    }
    return 0;
  }

  /** Nối từ trong bài học với mục từ điển cùng chữ để tìm kiếm không ra hai kết quả. */
  async linkLexicon() {
    const parts = Object.values(enumData.PART_OF_SPEECH);
    await this.ds.query(
      `UPDATE learning_items i SET "legacyVocabularyId" = (
         SELECT v.id FROM vocabularies v
         LEFT JOIN unnest($1::text[], $2::text[]) AS p(code, name) ON p.code = v."partOfSpeech"
         WHERE v."normalizedWord" = LOWER(i.key) AND v."isDeleted" = false
         ORDER BY (LOWER(p.name) = LOWER(i.data->>'pos')) DESC NULLS LAST, v."cefrLevel", v.id LIMIT 1)
       WHERE i.language = 'en' AND i.kind = 'word' AND i."legacyVocabularyId" IS NULL
         AND i."isDeleted" = false AND i."ownerUserId" IS NULL`,
      [parts.map(part => part.code), parts.map(part => part.name)],
    );
  }

  /** Phát hành lại khóa để người học thấy đơn vị vừa thêm hoặc vừa gỡ. */
  async publishCourse(slug: string, user: any, note: string) {
    const course = await this.ds
      .getRepository(LearnCourseEntity)
      .findOneBy({ slug, isDeleted: false });
    if (course) await this.services.publisher.publish(course.id, { note }, user);
  }
}
