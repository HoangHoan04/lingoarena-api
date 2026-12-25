import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityTarget, In, ObjectLiteral } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { ApiException, BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import {
  ContentReviewEntity,
  ExerciseEntity,
  GradedStoryEntity,
  HanziCharacterEntity,
  LearnCourseEntity,
  LearnCourseVersionEntity,
  LearnLessonEntity,
  LearnSectionEntity,
  LearnUnitEntity,
} from '~/entities';
import { EXERCISE_TYPES, templateOf, validatePayload } from '../../exercise/core';
import { LexiconService, toPinyin } from '../../lexicon/service';
import { AuditService } from '../../platform/service';

const LESSON_TYPES = [
  'NEW',
  'PRACTICE',
  'LISTENING',
  'STORY',
  'SPEAKING',
  'WRITING_HANZI',
  'TONE',
  'TEST',
];

export function exerciseTitle(type: string, payload: Record<string, any>): string {
  const pairs = payload.pairs?.map((pair: any) => pair.left).join(', ');
  const text =
    payload.prompt || payload.title || payload.char || payload.dialogue?.[0]?.text || pairs;
  return String(text || type).slice(0, 200);
}

/** Trạng thái của bài và đơn vị suy từ các câu bên trong, không lưu riêng. */
export function rollup(statuses: string[]): string {
  if (!statuses.length) return 'DRAFT';
  for (const status of ['CHANGES_REQUESTED', 'PENDING', 'DRAFT']) {
    if (statuses.includes(status)) return status;
  }
  return statuses.every(status => status === 'PUBLISHED') ? 'PUBLISHED' : 'APPROVED';
}

const text = (value: unknown, label: string, max = 255): string => {
  const result = String(value ?? '').trim();
  if (!result) throw new BusinessException(`Thiếu ${label}`);
  if (result.length > max) throw new BusinessException(`${label} dài quá ${max} ký tự`);
  return result;
};

@Injectable()
export class CourseBuilderService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly lexicon: LexiconService,
    private readonly audit: AuditService,
  ) {}

  private repo<T extends ObjectLiteral>(entity: EntityTarget<T>) {
    return this.ds.getRepository(entity);
  }

  private async find<T extends ObjectLiteral>(entity: EntityTarget<T>, id: string, label: string) {
    const row = await this.repo(entity).findOneBy({ id, isDeleted: false } as any);
    if (!row) throw new NotFoundException(`Không tìm thấy ${label}`);
    return row;
  }

  private async nextOrder(entity: EntityTarget<any>, where: Record<string, any>) {
    const max = await this.repo(entity).maximum('sortOrder' as any, { ...where, isDeleted: false });
    return max === null ? 0 : Number(max) + 1;
  }

  // ---------- Khóa ----------

  async courses() {
    const rows = await this.repo(LearnCourseEntity).find({
      where: { isDeleted: false },
      order: { sortOrder: 'ASC', createdAt: 'ASC' },
    });
    const versions = await this.repo(LearnCourseVersionEntity).findBy({
      courseId: In(rows.map(row => row.id)),
    });
    return rows.map(row => {
      const own = versions.filter(item => item.courseId === row.id);
      const last = Math.max(0, ...own.map(item => item.versionNo));
      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        description: row.description,
        fromLang: row.fromLang,
        toLang: row.toLang,
        levelFramework: row.levelFramework,
        status: row.status,
        currentVersion: own.find(item => item.status === 'LIVE')?.versionNo ?? null,
        draftVersion: last + 1,
      };
    });
  }

  async saveCourse(body: Record<string, any>, user: UserDto, id?: string) {
    const repo = this.repo(LearnCourseEntity);
    const row = id ? await this.find(LearnCourseEntity, id, 'khóa học') : repo.create({});
    if (!id) {
      row.toLang = body.toLang;
      if (!['en', 'zh-Hans'].includes(row.toLang)) {
        throw new BusinessException('Ngôn ngữ học phải là en hoặc zh-Hans');
      }
      row.fromLang = 'vi';
      row.levelFramework = body.levelFramework || (row.toLang === 'en' ? 'CEFR' : 'HSK');
      row.createdBy = user.id;
    }
    if (body.name !== undefined || !id) row.name = text(body.name, 'tên khóa');
    if (body.slug !== undefined || !id) {
      row.slug = text(body.slug, 'đường dẫn', 100).toLowerCase();
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(row.slug)) {
        throw new BusinessException('Đường dẫn chỉ gồm chữ thường, số và dấu gạch ngang');
      }
      const other = await repo.findOneBy({ slug: row.slug, isDeleted: false });
      if (other && other.id !== id)
        throw new BusinessException('Đường dẫn này đã có khóa khác dùng');
    }
    if (body.description !== undefined) row.description = body.description;
    row.updatedBy = user.id;
    const saved = await repo.save(row);
    await this.audit.log(
      user,
      id ? 'UPDATE' : 'CREATE',
      'LearnCourse',
      saved.id,
      `Khóa ${saved.name}`,
    );
    return (await this.courses()).find(item => item.id === saved.id);
  }

  async tree(courseId: string) {
    const course = await this.find(LearnCourseEntity, courseId, 'khóa học');
    const where = { courseId, isDeleted: false };
    const order = { sortOrder: 'ASC', createdAt: 'ASC' } as const;
    const [sections, units, lessons, exercises, pending] = await Promise.all([
      this.repo(LearnSectionEntity).find({ where, order }),
      this.repo(LearnUnitEntity).find({ where, order }),
      this.repo(LearnLessonEntity).find({ where, order }),
      this.repo(ExerciseEntity).find({
        where,
        select: { id: true, lessonId: true, status: true },
      }),
      this.repo(ContentReviewEntity).countBy({ courseId, status: 'PENDING', isDeleted: false }),
    ]);
    const statusOf = (lessonIds: string[]) =>
      rollup(exercises.filter(item => lessonIds.includes(item.lessonId)).map(item => item.status));
    const lessonView = (lesson: LearnLessonEntity) => ({
      id: lesson.id,
      name: lesson.name,
      lessonType: lesson.lessonType,
      xpReward: lesson.xpReward,
      exerciseCount: exercises.filter(item => item.lessonId === lesson.id).length,
      status: statusOf([lesson.id]),
      sortOrder: lesson.sortOrder,
    });
    const unitView = (unit: LearnUnitEntity) => {
      const own = lessons.filter(item => item.unitId === unit.id);
      return {
        id: unit.id,
        name: unit.name,
        canDo: unit.canDo,
        levelCode: unit.levelCode,
        status: statusOf(own.map(item => item.id)),
        sortOrder: unit.sortOrder,
        lessons: own.map(lessonView),
      };
    };
    return {
      course: (await this.courses()).find(item => item.id === course.id),
      stats: {
        units: units.length,
        lessons: lessons.length,
        exercises: exercises.length,
        pending,
      },
      sections: sections.map(section => ({
        id: section.id,
        name: section.name,
        description: section.description,
        levelCode: section.levelCode,
        sortOrder: section.sortOrder,
        units: units.filter(unit => unit.sectionId === section.id).map(unitView),
      })),
    };
  }

  /** Sắp lại thứ tự; kéo sang mục cha khác thì đổi luôn cha. */
  @DefTransaction()
  async reorder(courseId: string, body: { type: string; parentId?: string; ids: string[] }) {
    const entity = {
      section: LearnSectionEntity,
      unit: LearnUnitEntity,
      lesson: LearnLessonEntity,
    }[body.type] as EntityTarget<any>;
    if (!entity || !Array.isArray(body.ids))
      throw new BusinessException('Dữ liệu sắp xếp không hợp lệ');
    const parent: Record<string, string> = {};
    if (body.type === 'unit') {
      const section = await this.find(LearnSectionEntity, body.parentId, 'chặng');
      if (section.courseId !== courseId) throw new BusinessException('Chặng không thuộc khóa này');
      parent.sectionId = section.id;
    }
    if (body.type === 'lesson') {
      const unit = await this.find(LearnUnitEntity, body.parentId, 'đơn vị');
      if (unit.courseId !== courseId) throw new BusinessException('Đơn vị không thuộc khóa này');
      parent.unitId = unit.id;
    }
    for (const [sortOrder, id] of body.ids.entries()) {
      await this.repo(entity).update({ id, courseId }, { ...parent, sortOrder });
    }
    return this.tree(courseId);
  }

  // ---------- Chặng ----------

  async saveSection(body: Record<string, any>, user: UserDto, id?: string) {
    const repo = this.repo(LearnSectionEntity);
    let row: LearnSectionEntity;
    if (id) row = await this.find(LearnSectionEntity, id, 'chặng');
    else {
      const course = await this.find(LearnCourseEntity, body.courseId, 'khóa học');
      row = repo.create({
        courseId: course.id,
        sortOrder: await this.nextOrder(LearnSectionEntity, { courseId: course.id }),
        createdBy: user.id,
      });
    }
    if (body.name !== undefined || !id) row.name = text(body.name, 'tên chặng');
    if (body.levelCode !== undefined || !id) row.levelCode = text(body.levelCode, 'cấp độ', 20);
    if (body.description !== undefined) row.description = body.description;
    row.updatedBy = user.id;
    return repo.save(row);
  }

  // ---------- Đơn vị ----------

  private tip(value: unknown) {
    if (value === undefined) return undefined;
    if (value === null || value === '') return null;
    if (typeof value === 'string') return { blocks: [{ type: 'text', body: value }] };
    const blocks = (value as any).blocks;
    const types = ['text', 'table', 'mistake', 'example', 'hanviet'];
    if (!Array.isArray(blocks) || blocks.some(block => !types.includes(block?.type))) {
      throw new BusinessException('Phần mẹo ngữ pháp không đúng dạng');
    }
    return { blocks };
  }

  async saveUnit(body: Record<string, any>, user: UserDto, id?: string) {
    const repo = this.repo(LearnUnitEntity);
    let row: LearnUnitEntity;
    if (id) row = await this.find(LearnUnitEntity, id, 'đơn vị');
    else {
      const section = await this.find(LearnSectionEntity, body.sectionId, 'chặng');
      row = repo.create({
        courseId: section.courseId,
        sectionId: section.id,
        levelCode: section.levelCode,
        sortOrder: await this.nextOrder(LearnUnitEntity, { sectionId: section.id }),
        createdBy: user.id,
      });
    }
    if (body.name !== undefined || !id) row.name = text(body.name, 'tên đơn vị');
    if (body.levelCode !== undefined) row.levelCode = body.levelCode || row.levelCode;
    if (body.canDo !== undefined) row.canDo = body.canDo;
    if (body.grammarTip !== undefined) row.grammarTip = this.tip(body.grammarTip);
    if (Array.isArray(body.itemIds)) {
      const known = await this.lexicon.byIds(body.itemIds);
      const missing = body.itemIds.filter(item => !known.has(item));
      if (missing.length)
        throw new BusinessException(`${missing.length} mục kiến thức không tồn tại`);
      row.itemIds = [...new Set(body.itemIds as string[])];
    }
    row.updatedBy = user.id;
    const saved = await repo.save(row);
    return this.unit(saved.id);
  }

  async unit(id: string) {
    const unit = await this.find(LearnUnitEntity, id, 'đơn vị');
    const order = { sortOrder: 'ASC', createdAt: 'ASC' } as const;
    const lessons = await this.repo(LearnLessonEntity).find({
      where: { unitId: id, isDeleted: false },
      order,
    });
    const exercises = lessons.length
      ? await this.repo(ExerciseEntity).find({
          where: { lessonId: In(lessons.map(item => item.id)), isDeleted: false },
        })
      : [];
    const items = await this.lexicon.byIds(unit.itemIds);
    const used = new Set(exercises.flatMap(item => item.itemIds));
    const unused = unit.itemIds.filter(item => !used.has(item));
    const invalid = exercises.filter(item => validatePayload(item.type, item.payload).length);
    const empty = lessons.filter(lesson => !exercises.some(item => item.lessonId === lesson.id));
    const waiting = exercises.filter(item => !['APPROVED', 'PUBLISHED'].includes(item.status));
    const check = (key: string, ok: boolean, message: string) => ({ key, ok, message });
    return {
      ...unit,
      status: rollup(exercises.map(item => item.status)),
      items: unit.itemIds
        .filter(item => items.has(item))
        .map(item => this.lexicon.toItem(items.get(item))),
      lessons: lessons.map(lesson => ({
        id: lesson.id,
        name: lesson.name,
        lessonType: lesson.lessonType,
        xpReward: lesson.xpReward,
        sortOrder: lesson.sortOrder,
        exerciseCount: exercises.filter(item => item.lessonId === lesson.id).length,
        status: rollup(
          exercises.filter(item => item.lessonId === lesson.id).map(item => item.status),
        ),
      })),
      checks: [
        check('canDo', Boolean(unit.canDo), 'Có mục tiêu "làm được gì"'),
        check('tips', Boolean(unit.grammarTip?.blocks?.length), 'Có mẹo ngữ pháp'),
        check('items', unit.itemIds.length > 0, `${unit.itemIds.length} mục kiến thức`),
        check(
          'coverage',
          !unused.length,
          unused.length ? `${unused.length} mục chưa có câu nào luyện` : 'Mọi mục đều có câu luyện',
        ),
        check(
          'lessons',
          lessons.length > 0 && !empty.length,
          empty.length ? `${empty.length} bài chưa có câu` : `${lessons.length} bài học`,
        ),
        check(
          'valid',
          !invalid.length,
          invalid.length ? `${invalid.length} câu còn lỗi` : 'Mọi câu đúng cấu trúc',
        ),
        check(
          'approved',
          exercises.length > 0 && !waiting.length,
          waiting.length ? `${waiting.length} câu chưa duyệt` : 'Mọi câu đã duyệt',
        ),
      ],
    };
  }

  // ---------- Bài học ----------

  async saveLesson(body: Record<string, any>, user: UserDto, id?: string) {
    const repo = this.repo(LearnLessonEntity);
    let row: LearnLessonEntity;
    if (id) row = await this.find(LearnLessonEntity, id, 'bài học');
    else {
      const unit = await this.find(LearnUnitEntity, body.unitId, 'đơn vị');
      row = repo.create({
        courseId: unit.courseId,
        unitId: unit.id,
        lessonType: 'NEW',
        xpReward: 10,
        sortOrder: await this.nextOrder(LearnLessonEntity, { unitId: unit.id }),
        createdBy: user.id,
      });
    }
    if (body.name !== undefined || !id) row.name = text(body.name, 'tên bài');
    if (body.lessonType !== undefined) {
      if (!LESSON_TYPES.includes(body.lessonType))
        throw new BusinessException('Loại bài không hợp lệ');
      row.lessonType = body.lessonType;
    }
    if (body.xpReward !== undefined) {
      const xp = Number(body.xpReward);
      if (!Number.isInteger(xp) || xp < 0 || xp > 100) {
        throw new BusinessException('XP thưởng phải từ 0 đến 100');
      }
      row.xpReward = xp;
    }
    row.updatedBy = user.id;
    const saved = await repo.save(row);
    return this.lesson(saved.id);
  }

  async lesson(id: string) {
    const lesson = await this.find(LearnLessonEntity, id, 'bài học');
    const unit = await this.find(LearnUnitEntity, lesson.unitId, 'đơn vị');
    const exercises = await this.repo(ExerciseEntity).find({
      where: { lessonId: id, isDeleted: false },
      order: { sortOrder: 'ASC', createdAt: 'ASC' },
    });
    const stats = await this.stats(exercises.map(item => item.id));
    return {
      ...lesson,
      unitName: unit.name,
      status: rollup(exercises.map(item => item.status)),
      exercises: exercises.map(item => ({
        id: item.id,
        type: item.type,
        title: exerciseTitle(item.type, item.payload),
        status: item.status,
        source: item.source,
        isValid: !validatePayload(item.type, item.payload).length,
        errorRate: stats.get(item.id)?.errorRate ?? null,
        attempts: stats.get(item.id)?.attempts ?? 0,
        sortOrder: item.sortOrder,
      })),
    };
  }

  private async stats(ids: string[]): Promise<Map<string, any>> {
    if (!ids.length) return new Map();
    const rows = await this.ds.query(
      `SELECT "exerciseId", count(*)::int AS attempts,
         round((count(*) FILTER (WHERE NOT correct))::numeric / count(*), 4)::float AS "errorRate"
       FROM answer_events WHERE "exerciseId"::text = ANY($1) AND attempt = 1 AND NOT "isSkipped"
       GROUP BY 1`,
      [ids],
    );
    return new Map(rows.map((row: any) => [row.exerciseId, row]));
  }

  @DefTransaction()
  async reorderExercises(lessonId: string, ids: string[]) {
    for (const [sortOrder, id] of (ids || []).entries()) {
      await this.repo(ExerciseEntity).update({ id, lessonId }, { sortOrder });
    }
    return this.lesson(lessonId);
  }

  // ---------- Câu ----------

  private assertPayload(type: string, payload: any, language: string) {
    const info = EXERCISE_TYPES.find(item => item.code === type);
    const issues = validatePayload(type, payload);
    if (info && !(info.languages as readonly string[]).includes(language)) {
      issues.push({ path: 'type', message: `Dạng ${type} không dùng cho ngôn ngữ của khóa này` });
    }
    if (issues.length) {
      throw new ApiException(`Câu chưa hợp lệ: ${issues[0].message}`, 400, { issues });
    }
  }

  async saveExercise(body: Record<string, any>, user: UserDto, id?: string) {
    const repo = this.repo(ExerciseEntity);
    let row: ExerciseEntity;
    if (id) row = await this.find(ExerciseEntity, id, 'câu');
    else {
      const lesson = await this.find(LearnLessonEntity, body.lessonId, 'bài học');
      row = repo.create({
        courseId: lesson.courseId,
        lessonId: lesson.id,
        source: body.source === 'AI' ? 'AI' : 'EDITOR',
        sortOrder: await this.nextOrder(ExerciseEntity, { lessonId: lesson.id }),
        createdBy: user.id,
      });
    }
    if (body.type !== undefined) row.type = body.type;
    if (body.payload !== undefined) row.payload = body.payload;
    const course = await this.find(LearnCourseEntity, row.courseId, 'khóa học');
    this.assertPayload(row.type, row.payload, course.toLang);
    if (Array.isArray(body.itemIds)) {
      const known = await this.lexicon.byIds(body.itemIds);
      row.itemIds = [...new Set((body.itemIds as string[]).filter(item => known.has(item)))];
    }
    if (body.difficulty !== undefined) {
      row.difficulty = Math.min(5, Math.max(1, Math.round(Number(body.difficulty)) || 1));
    }
    if (body.hint !== undefined) row.hint = body.hint;
    if (body.explanationVi !== undefined) row.explanationVi = body.explanationVi;
    row.status = 'DRAFT';
    row.updatedBy = user.id;
    const saved = await repo.save(row);
    // Bản đang chờ duyệt không còn đúng nội dung nữa.
    await this.repo(ContentReviewEntity).update(
      { targetId: saved.id, status: In(['PENDING', 'CHANGES_REQUESTED']) },
      { isDeleted: true },
    );
    return this.exercise(saved.id);
  }

  async exercise(id: string) {
    const row = await this.find(ExerciseEntity, id, 'câu');
    const items = await this.lexicon.byIds(row.itemIds);
    const siblings = await this.repo(ExerciseEntity).find({
      where: { lessonId: row.lessonId, isDeleted: false },
      select: { id: true },
      order: { sortOrder: 'ASC', createdAt: 'ASC' },
    });
    const index = siblings.findIndex(item => item.id === id);
    const [place] = await this.ds.query(
      `SELECT l.name AS "lessonName", u.name AS "unitName",
         json_build_object('id', c.id, 'name', c.name, 'toLang', c."toLang") AS course
       FROM learn_lessons l JOIN learn_units u ON u.id = l."unitId"
       JOIN learn_courses c ON c.id = l."courseId"
       WHERE l.id = $1`,
      [row.lessonId],
    );
    return {
      ...row,
      ...place,
      title: exerciseTitle(row.type, row.payload),
      items: row.itemIds
        .filter(item => items.has(item))
        .map(item => this.lexicon.toItem(items.get(item))),
      issues: validatePayload(row.type, row.payload),
      position: index + 1,
      total: siblings.length,
      previousId: siblings[index - 1]?.id ?? null,
      nextId: siblings[index + 1]?.id ?? null,
    };
  }

  async duplicateExercise(id: string, user: UserDto) {
    const row = await this.find(ExerciseEntity, id, 'câu');
    return this.saveExercise(
      {
        lessonId: row.lessonId,
        type: row.type,
        payload: row.payload,
        itemIds: row.itemIds,
        difficulty: row.difficulty,
        hint: row.hint,
        explanationVi: row.explanationVi,
      },
      user,
    );
  }

  /** Xóa mềm cả cây bên dưới. Người học vẫn thấy bản đã xuất bản cho tới lần xuất bản sau. */
  @DefTransaction()
  async remove(type: 'section' | 'unit' | 'lesson' | 'exercise', id: string, user: UserDto) {
    const gone = { isDeleted: true, deletedAt: new Date(), deletedBy: user.id };
    const names = { section: 'chặng', unit: 'đơn vị', lesson: 'bài học', exercise: 'câu' };
    const root = {
      section: LearnSectionEntity,
      unit: LearnUnitEntity,
      lesson: LearnLessonEntity,
      exercise: ExerciseEntity,
    }[type] as EntityTarget<any>;
    await this.find(root, id, names[type]);
    let units: string[] = type === 'unit' ? [id] : [];
    let lessons: string[] = type === 'lesson' ? [id] : [];
    if (type === 'section') {
      await this.repo(LearnSectionEntity).update({ id }, gone);
      units = (await this.repo(LearnUnitEntity).findBy({ sectionId: id })).map(item => item.id);
    }
    if (units.length) {
      await this.repo(LearnUnitEntity).update({ id: In(units) }, gone);
      lessons = (await this.repo(LearnLessonEntity).findBy({ unitId: In(units) })).map(i => i.id);
    }
    let exercises = type === 'exercise' ? [id] : [];
    if (lessons.length) {
      await this.repo(LearnLessonEntity).update({ id: In(lessons) }, gone);
      exercises = (await this.repo(ExerciseEntity).findBy({ lessonId: In(lessons) })).map(
        i => i.id,
      );
    }
    if (exercises.length) {
      await this.repo(ExerciseEntity).update({ id: In(exercises) }, gone);
      await this.repo(ContentReviewEntity).update({ targetId: In(exercises) }, { isDeleted: true });
    }
    await this.audit.log(user, 'DELETE', 'LearnContent', id, `Xóa ${names[type]}`);
    return {
      deleted: { units: units.length, lessons: lessons.length, exercises: exercises.length },
    };
  }

  // ---------- Gửi duyệt ----------

  @DefTransaction()
  async submit(type: string, id: string, user: UserDto) {
    if (type === 'story') return this.submitStory(id, user);
    let where: Record<string, any>;
    if (type === 'exercise') where = { id };
    else if (type === 'lesson') where = { lessonId: id };
    else if (type === 'unit') {
      const lessons = await this.repo(LearnLessonEntity).findBy({ unitId: id, isDeleted: false });
      where = { lessonId: In(lessons.map(item => item.id)) };
    } else throw new BusinessException('Loại nội dung không hợp lệ');
    const rows = await this.repo(ExerciseEntity).findBy({
      ...where,
      isDeleted: false,
      status: In(['DRAFT', 'CHANGES_REQUESTED']),
    });
    if (!rows.length) throw new BusinessException('Không có câu nào cần gửi duyệt');
    const broken = rows.filter(row => validatePayload(row.type, row.payload).length);
    if (broken.length) {
      throw new ApiException(`${broken.length} câu còn lỗi, hãy sửa trước khi gửi`, 400, {
        exerciseIds: broken.map(row => row.id),
      });
    }
    const reviews = this.repo(ContentReviewEntity);
    for (const row of rows) {
      const old = await reviews.findOneBy({
        targetId: row.id,
        status: 'CHANGES_REQUESTED',
        isDeleted: false,
      });
      await reviews.save(
        reviews.create({
          ...(old || {}),
          targetType: 'exercise',
          targetId: row.id,
          courseId: row.courseId,
          title: exerciseTitle(row.type, row.payload),
          location: await this.location(row.lessonId),
          exerciseType: row.type,
          source: row.source,
          status: 'PENDING',
          submittedById: user.id,
          submittedAt: new Date(),
          createdBy: user.id,
        }),
      );
      await this.repo(ExerciseEntity).update({ id: row.id }, { status: 'PENDING' });
    }
    return { submitted: rows.length };
  }

  async location(lessonId: string): Promise<string | undefined> {
    const [row] = await this.ds.query(
      `SELECT u.name || ' · ' || l.name AS place FROM learn_lessons l JOIN learn_units u ON u.id = l."unitId" WHERE l.id = $1`,
      [lessonId],
    );
    return row?.place;
  }

  private async submitStory(id: string, user: UserDto) {
    const story = await this.find(GradedStoryEntity, id, 'truyện');
    if (!['DRAFT', 'CHANGES_REQUESTED'].includes(story.status)) {
      throw new BusinessException('Truyện này đã gửi duyệt');
    }
    const reviews = this.repo(ContentReviewEntity);
    const old = await reviews.findOneBy({
      targetId: id,
      status: 'CHANGES_REQUESTED',
      isDeleted: false,
    });
    await reviews.save(
      reviews.create({
        ...(old || {}),
        targetType: 'story',
        targetId: id,
        title: story.title,
        location: `Truyện ${story.level}`,
        status: 'PENDING',
        submittedById: user.id,
        submittedAt: new Date(),
        createdBy: user.id,
      }),
    );
    story.status = 'PENDING';
    await this.repo(GradedStoryEntity).save(story);
    return { submitted: 1 };
  }

  // ---------- Tra cứu cho trình soạn ----------

  exerciseTypes(language?: string) {
    return EXERCISE_TYPES.filter(
      item => !language || (item.languages as readonly string[]).includes(language),
    ).map(item => ({
      ...item,
      template: templateOf(item.code, language || item.languages[item.languages.length - 1]),
    }));
  }

  async character(char: string) {
    const row = await this.repo(HanziCharacterEntity).findOneBy({ char });
    const reading = toPinyin(char);
    if (!row && !reading) throw new NotFoundException('Không phải chữ Hán');
    return {
      char,
      pinyin: row?.pinyin || reading,
      meaningVi: row?.meaningVi || null,
      hanViet: row?.hanViet || null,
      radical: row?.radical || null,
      strokeCount: row?.strokeCount ?? null,
      hasStrokeData: Boolean(row?.strokeCount),
    };
  }
}
