import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { UserDto } from '~/dto';
import {
  ContentAudioEntity,
  ExerciseEntity,
  HanziCharacterEntity,
  LearnCourseEntity,
  LearnCourseVersionEntity,
  LearnLessonEntity,
  LearnSectionEntity,
  LearnUnitEntity,
} from '~/entities';
import { compileExercise, Exercise, validatePayload } from '../../exercise/core';
import { toPinyin } from '../../lexicon/service';
import { bucket, PlatformService } from '../../platform/service';
import { CourseSnapshot, SnapshotUnit, unitsOf } from './snapshot.types';

const CACHE_LIMIT = 8;
const READY = ['APPROVED', 'PUBLISHED'];

export type BuildReport = {
  snapshot: CourseSnapshot;
  added: number;
  updated: number;
  removed: number;
  affectedUnits: string[];
  blockers: string[];
  warnings: string[];
  exerciseIds: string[];
};

/** Dựng, lưu và đọc ảnh chụp khóa học. Ảnh chụp không đổi sau khi xuất bản nên giữ trong bộ nhớ. */
@Injectable()
export class SnapshotService {
  private readonly cache = new Map<string, CourseSnapshot>();

  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
  ) {}

  async load(versionId: string): Promise<CourseSnapshot> {
    const hit = this.cache.get(versionId);
    if (hit) return hit;
    const row = await this.ds
      .getRepository(LearnCourseVersionEntity)
      .findOne({ where: { id: versionId }, select: { id: true, snapshot: true } });
    if (!row) throw new NotFoundException('Không tìm thấy bản phát hành');
    if (this.cache.size >= CACHE_LIMIT) this.cache.delete(this.cache.keys().next().value);
    const snapshot = row.snapshot as CourseSnapshot;
    this.cache.set(versionId, snapshot);
    return snapshot;
  }

  /** Bản đang mở cho người này: bản thử nếu nằm trong tỷ lệ mở, không thì bản chính. */
  async versionFor(courseId: string, userId?: string): Promise<LearnCourseVersionEntity | null> {
    const rows = await this.ds.getRepository(LearnCourseVersionEntity).find({
      where: { courseId, status: In(['LIVE', 'ROLLOUT']) },
      order: { versionNo: 'DESC' },
    });
    const trial = rows.find(row => row.status === 'ROLLOUT');
    if (trial && userId && bucket(`${courseId}:${userId}`) < trial.rolloutPercent) return trial;
    return rows.find(row => row.status === 'LIVE') || null;
  }

  async forUser(courseId: string, userId?: string) {
    const version = await this.versionFor(courseId, userId);
    if (!version) throw new NotFoundException('Khóa học chưa mở');
    return { snapshot: await this.load(version.id), versionNo: version.versionNo };
  }

  async publicCourses(user?: UserDto | null) {
    const [courses, flags] = await Promise.all([
      this.ds.getRepository(LearnCourseEntity).find({
        where: { isDeleted: false, status: 'PUBLISHED' },
        order: { sortOrder: 'ASC', createdAt: 'ASC' },
      }),
      this.platform.flags(user),
    ]);
    const result = [];
    for (const course of courses) {
      const version = await this.versionFor(course.id, user?.id);
      if (!version) continue;
      const { course: view } = await this.load(version.id);
      const isAvailable =
        flags.learning_path !== false && (course.toLang !== 'zh-Hans' || flags.course_zh !== false);
      result.push({ ...view, isAvailable });
    }
    return result;
  }

  /**
   * Biên dịch nội dung đã duyệt thành ảnh chụp. Câu đang sửa dở mà bản đang chạy có thì giữ bản cũ,
   * để sửa một câu không làm câu đó biến mất với người học.
   */
  async build(courseId: string): Promise<BuildReport> {
    const course = await this.ds
      .getRepository(LearnCourseEntity)
      .findOneBy({ id: courseId, isDeleted: false });
    if (!course) throw new NotFoundException('Không tìm thấy khóa học');
    const where = { courseId, isDeleted: false };
    const order = { sortOrder: 'ASC', createdAt: 'ASC' } as const;
    const [sections, units, lessons, exercises, audios, live] = await Promise.all([
      this.ds.getRepository(LearnSectionEntity).find({ where, order }),
      this.ds.getRepository(LearnUnitEntity).find({ where, order }),
      this.ds.getRepository(LearnLessonEntity).find({ where, order }),
      this.ds.getRepository(ExerciseEntity).find({ where, order }),
      this.ds.getRepository(ContentAudioEntity).findBy({ courseId, status: 'OK' }),
      this.versionFor(courseId),
    ]);
    const previous = live ? await this.load(live.id) : null;
    const oldUnits = new Map((previous ? unitsOf(previous) : []).map(unit => [unit.id, unit]));
    const oldExercises = new Map<string, Exercise>(
      [...oldUnits.values()]
        .flatMap(unit => unit.lessons)
        .flatMap(lesson => lesson.exercises)
        .map(exercise => [exercise.id, exercise]),
    );
    const characters = [
      ...new Set(exercises.filter(item => item.type === 'E16').map(item => item.payload.char)),
    ];
    const hanzi = characters.length
      ? await this.ds.getRepository(HanziCharacterEntity).findBy({ char: In(characters) })
      : [];
    const audioByText = new Map(audios.map(row => [`${row.lang}:${row.text}`, row.audioUrl]));
    const context = {
      toLang: course.toLang as 'en' | 'zh-Hans',
      reading: toPinyin,
      audio: (text: string, lang: string) => audioByText.get(`${lang}:${text}`),
      hanzi: (char: string) => {
        const row = hanzi.find(item => item.char === char);
        return row && { pinyin: row.pinyin, meaningVi: row.meaningVi, hanViet: row.hanViet };
      },
    };

    const report: Omit<BuildReport, 'snapshot'> = {
      added: 0,
      updated: 0,
      removed: 0,
      affectedUnits: [],
      blockers: [],
      warnings: [],
      exerciseIds: [],
    };
    const kept = new Set<string>();
    let unitOrder = 0;
    const builtSections = sections.map((section, sectionIndex) => {
      const builtUnits: SnapshotUnit[] = [];
      for (const unit of units.filter(item => item.sectionId === section.id)) {
        let changed = !oldUnits.has(unit.id);
        const builtLessons = [];
        for (const lesson of lessons.filter(item => item.unitId === unit.id)) {
          const compiled: Exercise[] = [];
          for (const exercise of exercises.filter(item => item.lessonId === lesson.id)) {
            const label = `${unit.name} · ${lesson.name} · câu ${exercise.sortOrder + 1}`;
            const old = oldExercises.get(exercise.id);
            if (!READY.includes(exercise.status)) {
              if (old) {
                compiled.push(old);
                kept.add(exercise.id);
                report.warnings.push(`${label}: đang sửa, giữ bản đã xuất bản`);
              } else {
                report.warnings.push(`${label}: chưa duyệt nên không đưa vào bản này`);
              }
              continue;
            }
            const issues = validatePayload(exercise.type, exercise.payload);
            if (issues.length) {
              report.blockers.push(`${label}: ${issues[0].message}`);
              continue;
            }
            const next = compileExercise({ ...exercise, id: exercise.id as string }, context);
            compiled.push(next);
            kept.add(exercise.id);
            report.exerciseIds.push(exercise.id);
            if (!old) report.added++;
            else if (JSON.stringify(sortKeys(old)) !== JSON.stringify(sortKeys(next)))
              report.updated++;
            else continue;
            changed = true;
          }
          if (!compiled.length) {
            report.warnings.push(`${unit.name} · ${lesson.name}: chưa có câu nào sẵn sàng`);
            continue;
          }
          builtLessons.push({
            id: lesson.id,
            order: builtLessons.length + 1,
            title: lesson.name,
            type: lesson.lessonType,
            xpReward: lesson.xpReward,
            exercises: compiled,
          });
        }
        if (changed && builtLessons.length) report.affectedUnits.push(unit.name);
        if (!builtLessons.length) continue;
        if (!unit.canDo) report.warnings.push(`${unit.name}: chưa có mục tiêu "làm được gì"`);
        builtUnits.push({
          id: unit.id,
          order: ++unitOrder,
          title: unit.name,
          canDo: unit.canDo || '',
          tips: unit.grammarTip?.blocks || [],
          itemIds: unit.itemIds || [],
          lessons: builtLessons,
        });
      }
      return {
        id: section.id,
        order: sectionIndex + 1,
        levelCode: section.levelCode,
        title: section.name,
        description: section.description || '',
        units: builtUnits,
      };
    });
    const filled = builtSections.filter(section => section.units.length);
    report.removed = [...oldExercises.keys()].filter(id => !kept.has(id)).length;
    if (!unitOrder) report.blockers.push('Khóa chưa có đơn vị nào có câu đã duyệt');
    return {
      ...report,
      snapshot: {
        course: {
          id: course.id,
          slug: course.slug,
          title: course.name,
          description: course.description || '',
          fromLang: course.fromLang,
          toLang: course.toLang as 'en' | 'zh-Hans',
          levelFramework: course.levelFramework,
          levels: [...new Set(filled.map(section => section.levelCode))],
          unitCount: unitOrder,
        },
        sections: filled,
      },
    };
  }
}

/** jsonb của Postgres không giữ thứ tự khóa nên phải sắp lại trước khi so. */
export function sortKeys(value: any): any {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .filter(key => value[key] !== undefined)
        .map(key => [key, sortKeys(value[key])]),
    );
  }
  return value;
}
