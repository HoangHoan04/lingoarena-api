import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, IsNull, MoreThan } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import {
  LearnCourseEntity,
  LearnSessionEntity,
  UserCourseEntity,
  UserLessonProgressEntity,
  UserProfileEntity,
  UserUnitProgressEntity,
} from '~/entities';
import { EngagementService } from '../../engagement/service';
import { LexiconService } from '../../lexicon/service';
import { MemoryService } from '../../memory/service';
import { startOfLocalDay } from '../../platform/helpers';
import { PlatformService, QuotaService } from '../../platform/service';
import { EnrollCourseDto } from '../dto';
import { SnapshotService } from './snapshot.service';
import { CourseSnapshot, sectionOf, SnapshotUnit, unitsOf } from './snapshot.types';

const SECONDS_PER_EXERCISE = 15;
export const UNIT_TEST = { questionCount: 12, passPercent: 70, xp: 30, gems: 10 };
export const JUMP_TEST = { questionCount: 15, passPercent: 80 };

export type Progress = {
  lessons: Map<string, UserLessonProgressEntity>;
  units: Map<string, UserUnitProgressEntity>;
};

@Injectable()
export class PathService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly snapshots: SnapshotService,
    private readonly platform: PlatformService,
    private readonly quota: QuotaService,
    private readonly engagement: EngagementService,
    private readonly memory: MemoryService,
    private readonly lexicon: LexiconService,
  ) {}

  private userCourses() {
    return this.ds.getRepository(UserCourseEntity);
  }

  async progress(userId: string, courseId: string): Promise<Progress> {
    const [lessons, units] = await Promise.all([
      this.ds.getRepository(UserLessonProgressEntity).findBy({ userId, courseId }),
      this.ds.getRepository(UserUnitProgressEntity).findBy({ userId, courseId }),
    ]);
    return {
      lessons: new Map(lessons.map(row => [row.lessonId, row])),
      units: new Map(units.map(row => [row.unitId, row])),
    };
  }

  /** Mở tuần tự: đơn vị đầu tiên chưa xong là đơn vị đang học, phía sau bị khóa. */
  pathUnits(snapshot: CourseSnapshot, progress: Progress) {
    let activeFound = false;
    return unitsOf(snapshot).map(unit => {
      const row = progress.units.get(unit.id);
      const done =
        Boolean(row?.completedAt) ||
        unit.lessons.every(lesson => progress.lessons.get(lesson.id)?.completedAt);
      const status = done ? 'COMPLETED' : activeFound ? 'LOCKED' : 'ACTIVE';
      if (status === 'ACTIVE') activeFound = true;
      let currentFound = false;
      const lessons = unit.lessons.map(lesson => {
        const own = progress.lessons.get(lesson.id);
        let lessonStatus = 'LOCKED';
        if (done || own?.completedAt) lessonStatus = 'COMPLETED';
        else if (status === 'ACTIVE' && !currentFound) {
          lessonStatus = 'CURRENT';
          currentFound = true;
        }
        return {
          id: lesson.id,
          order: lesson.order,
          title: lesson.title,
          type: lesson.type,
          status: lessonStatus,
          exerciseCount: lesson.exercises.length,
          estimatedMinutes: Math.max(
            1,
            Math.round((lesson.exercises.length * SECONDS_PER_EXERCISE) / 60),
          ),
          xpReward: lesson.xpReward,
          bestAccuracy: own?.timesCompleted ? own.bestAccuracy : undefined,
          timesCompleted: own?.timesCompleted || 0,
        };
      });
      return {
        id: unit.id,
        order: unit.order,
        title: unit.title,
        canDo: unit.canDo,
        hasTips: unit.tips.length > 0,
        status,
        lessons,
      };
    });
  }

  private async myCourse(row: UserCourseEntity) {
    const { snapshot } = await this.snapshots.forUser(row.courseId, row.userId);
    const units = this.pathUnits(snapshot, await this.progress(row.userId, row.courseId));
    const current = units.find(unit => unit.status === 'ACTIVE');
    const timezone = await this.platform.timezone(row.userId);
    const today = await this.platform.today(row.userId);
    const [xp] = await this.ds.query(
      `SELECT COALESCE(SUM((result->>'xp')::int), 0)::int AS xp FROM learn_sessions
       WHERE "userId" = $1 AND "courseId" = $2 AND "completedAt" >= $3`,
      [row.userId, row.courseId, startOfLocalDay(today, timezone)],
    );
    return {
      course: { ...snapshot.course, isAvailable: true },
      isActive: row.isActive,
      goal: row.goal || undefined,
      examCode: row.examCode || undefined,
      placementLevel: row.placementLevel || undefined,
      currentLessonId: current?.lessons.find(lesson => lesson.status === 'CURRENT')?.id,
      currentUnit: current && {
        id: current.id,
        order: current.order,
        title: current.title,
        sectionLevel: sectionOf(snapshot, current.id).levelCode,
      },
      unitCount: units.length,
      completedUnits: units.filter(unit => unit.status === 'COMPLETED').length,
      todayXp: xp.xp,
      lastStudiedAt: row.lastStudiedAt || undefined,
    };
  }

  async myCourses(userId: string) {
    const rows = await this.userCourses().find({
      where: { userId },
      order: { isActive: 'DESC', lastStudiedAt: { direction: 'DESC', nulls: 'LAST' } },
    });
    const result = [];
    for (const row of rows) {
      if (await this.snapshots.versionFor(row.courseId, userId))
        result.push(await this.myCourse(row));
    }
    return result;
  }

  async activeCourse(userId: string): Promise<UserCourseEntity | null> {
    return this.userCourses().findOneBy({ userId, isActive: true });
  }

  private async assertOpen(courseId: string, user: UserDto) {
    await this.platform.requireFlag('learning_path', user);
    const course = await this.ds
      .getRepository(LearnCourseEntity)
      .findOneBy({ id: courseId, isDeleted: false, status: 'PUBLISHED' });
    if (!course) throw new NotFoundException('Không tìm thấy khóa học');
    if (course.toLang === 'zh-Hans') await this.platform.requireFlag('course_zh', user);
  }

  @DefTransaction()
  async enroll(user: UserDto, dto: EnrollCourseDto) {
    await this.assertOpen(dto.courseId, user);
    await this.userCourses().upsert(
      {
        userId: user.id,
        courseId: dto.courseId,
        createdBy: user.id,
        ...(dto.goal ? { goal: dto.goal } : {}),
        ...(dto.examCode ? { examCode: dto.examCode } : {}),
      },
      ['userId', 'courseId'],
    );
    if (dto.dailyGoalXp) {
      await this.platform.updateUserSettings(user.id, {
        learning: { dailyGoalXp: dto.dailyGoalXp },
      });
    }
    return this.activate(user, dto.courseId);
  }

  @DefTransaction()
  async activate(user: UserDto, courseId: string) {
    const row = await this.userCourses().findOneBy({ userId: user.id, courseId });
    if (!row) throw new NotFoundException('Bạn chưa học khóa này');
    await this.userCourses().update({ userId: user.id }, { isActive: false });
    await this.userCourses().update(row.id, { isActive: true });
    return this.myCourse({ ...row, isActive: true } as UserCourseEntity);
  }

  async completeOnboarding(userId: string) {
    await this.ds
      .getRepository(UserProfileEntity)
      .update({ userId, onboardingCompletedAt: IsNull() }, { onboardingCompletedAt: new Date() });
  }

  async home(user: UserDto) {
    const active = await this.activeCourse(user.id);
    const open = active && (await this.snapshots.versionFor(active.courseId, user.id));
    const engagement = await this.engagement.home(user);
    const [unread] = await this.ds.query(
      `SELECT COUNT(*)::int AS count FROM notifications
       WHERE "userId" = $1 AND "readAt" IS NULL AND "isDeleted" = false`,
      [user.id],
    );
    return {
      course: open ? await this.myCourse(active) : null,
      ...engagement,
      due: await this.memory.dueCount(user.id),
      plan: await this.quota.planCode(user.id),
      unreadNotifications: unread.count,
    };
  }

  async path(user: UserDto, courseId?: string) {
    const id = courseId || (await this.activeCourse(user.id))?.courseId;
    if (!id) throw new BusinessException('Bạn chưa chọn khóa học', -1, { code: 'NO_COURSE' });
    await this.assertOpen(id, user);
    const { snapshot, versionNo } = await this.snapshots.forUser(id, user.id);
    const units = this.pathUnits(snapshot, await this.progress(user.id, id));
    const byId = new Map(units.map(unit => [unit.id, unit]));
    const open = await this.ds.getRepository(LearnSessionEntity).findOne({
      where: {
        userId: user.id,
        courseId: id,
        type: 'LESSON',
        completedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
      },
      order: { createdAt: 'DESC' },
    });
    const [answered] = open
      ? await this.ds.query(
          'SELECT COUNT(DISTINCT "exerciseId")::int AS count FROM answer_events WHERE "sessionId" = $1',
          [open.id],
        )
      : [];
    return {
      course: { ...snapshot.course, isAvailable: true },
      version: String(versionNo),
      isCompleted: units.every(unit => unit.status === 'COMPLETED'),
      resumeSession:
        open && answered.count > 0
          ? {
              id: open.id,
              lessonId: open.lessonId,
              remaining: Math.max(0, open.exercises.length - answered.count),
            }
          : undefined,
      sections: snapshot.sections.map(section => {
        const own = section.units.map(unit => byId.get(unit.id));
        const completed = own.filter(unit => unit.status === 'COMPLETED').length;
        return {
          id: section.id,
          order: section.order,
          levelCode: section.levelCode,
          title: section.title,
          description: section.description,
          unitCount: own.length,
          completedUnits: completed,
          status:
            completed === own.length
              ? 'COMPLETED'
              : own.some(unit => unit.status === 'ACTIVE')
                ? 'ACTIVE'
                : 'LOCKED',
          units: own,
        };
      }),
    };
  }

  /** Tìm đơn vị trong bản khóa mà người học đang dùng. */
  async locateUnit(userId: string, unitId: string) {
    const [row] = await this.ds.query('SELECT "courseId" FROM learn_units WHERE id = $1', [unitId]);
    if (!row) throw new NotFoundException('Không tìm thấy đơn vị');
    const { snapshot } = await this.snapshots.forUser(row.courseId, userId);
    const unit = unitsOf(snapshot).find(item => item.id === unitId);
    if (!unit) throw new NotFoundException('Không tìm thấy đơn vị');
    return { snapshot, unit, courseId: row.courseId as string };
  }

  async unit(userId: string, unitId: string) {
    const { snapshot, courseId } = await this.locateUnit(userId, unitId);
    const progress = await this.progress(userId, courseId);
    const unit = this.pathUnits(snapshot, progress).find(item => item.id === unitId);
    return {
      ...unit,
      lastTest: progress.units.get(unitId)?.lastTest || undefined,
      test: UNIT_TEST,
    };
  }

  async tips(userId: string, unitId: string) {
    const { unit } = await this.locateUnit(userId, unitId);
    const words = await this.unitWords(unit);
    return { unitId, title: unit.title, blocks: unit.tips, words };
  }

  private async unitWords(unit: SnapshotUnit) {
    const items = await this.lexicon.byIds(unit.itemIds);
    return unit.itemIds
      .map(id => items.get(id))
      .filter(item => item && !item.isDeleted && ['word', 'char'].includes(item.kind))
      .map(item => ({
        itemId: item.id,
        text: item.key,
        reading: item.reading || undefined,
        meaningVi: item.meaningVi,
        hanViet: item.data?.hanViet || undefined,
        audioUrl: item.audioUrls?.[0],
      }));
  }

  /** Đánh dấu bỏ qua các đơn vị đứng trước `unitId` (xếp lớp, thi vượt). */
  async skipBefore(userId: string, courseId: string, snapshot: CourseSnapshot, unitId: string) {
    const units = unitsOf(snapshot);
    const before = units.slice(
      0,
      units.findIndex(unit => unit.id === unitId),
    );
    const progress = await this.progress(userId, courseId);
    const open = before.filter(unit => !progress.units.get(unit.id)?.completedAt);
    if (!open.length) return 0;
    const now = new Date();
    await this.ds.getRepository(UserUnitProgressEntity).upsert(
      open.map(unit => ({ userId, courseId, unitId: unit.id, completedAt: now, isSkipped: true })),
      ['userId', 'unitId'],
    );
    return open.length;
  }
}
