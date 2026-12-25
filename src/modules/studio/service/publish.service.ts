import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { ApiException, BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { ExerciseEntity, LearnCourseEntity, LearnCourseVersionEntity } from '~/entities';
import { SnapshotService } from '../../learn/service';
import { AuditService } from '../../platform/service';

@Injectable()
export class PublishService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly snapshots: SnapshotService,
    private readonly audit: AuditService,
  ) {}

  private versions() {
    return this.ds.getRepository(LearnCourseVersionEntity);
  }

  private async nextNo(courseId: string) {
    return Number((await this.versions().maximum('versionNo', { courseId })) || 0) + 1;
  }

  async preview(courseId: string) {
    const { snapshot, exerciseIds, ...report } = await this.snapshots.build(courseId);
    return {
      nextVersion: await this.nextNo(courseId),
      ...report,
      totals: {
        units: snapshot.course.unitCount,
        exercises: snapshot.sections
          .flatMap(section => section.units)
          .flatMap(unit => unit.lessons)
          .reduce((sum, lesson) => sum + lesson.exercises.length, 0),
      },
    };
  }

  private percent(value: unknown): number {
    const percent = value === undefined || value === null ? 100 : Number(value);
    if (!Number.isInteger(percent) || percent < 1 || percent > 100) {
      throw new BusinessException('Tỷ lệ mở phải từ 1 đến 100');
    }
    return percent;
  }

  /** Bản mở 100% thay bản chính; bản mở một phần chạy song song với bản chính. */
  private async release(
    courseId: string,
    input: Partial<LearnCourseVersionEntity>,
    percent: number,
    user: UserDto,
  ) {
    await this.ds.query('SELECT id FROM learn_courses WHERE id = $1 FOR UPDATE', [courseId]);
    const live = await this.versions().findOneBy({ courseId, status: 'LIVE' });
    const isLive = percent === 100 || !live;
    await this.versions().update(
      { courseId, status: In(isLive ? ['LIVE', 'ROLLOUT'] : ['ROLLOUT']) },
      { status: 'SUPERSEDED' },
    );
    const row = await this.versions().save(
      this.versions().create({
        ...input,
        courseId,
        versionNo: await this.nextNo(courseId),
        status: isLive ? 'LIVE' : 'ROLLOUT',
        rolloutPercent: isLive ? 100 : percent,
        publishedAt: new Date(),
        publishedByName: user.fullName || user.name || user.username || 'Quản trị viên',
        createdBy: user.id,
      }),
    );
    await this.ds
      .getRepository(LearnCourseEntity)
      .update({ id: courseId }, { status: 'PUBLISHED' });
    return this.view(row);
  }

  private view(row: LearnCourseVersionEntity) {
    return {
      id: row.id,
      courseId: row.courseId,
      version: row.versionNo,
      publishedAt: row.publishedAt,
      publishedBy: row.publishedByName,
      summary: row.note || '',
      changeCount: row.changeCount,
      status: row.status,
      rolloutPercent: row.rolloutPercent,
    };
  }

  @DefTransaction()
  async publish(courseId: string, body: { note?: string; rolloutPercent?: number }, user: UserDto) {
    const percent = this.percent(body.rolloutPercent);
    const report = await this.snapshots.build(courseId);
    if (report.blockers.length) {
      throw new ApiException('Chưa xuất bản được, còn mục phải sửa', 400, {
        blockers: report.blockers,
      });
    }
    const changeCount = report.added + report.updated + report.removed;
    const version = await this.release(
      courseId,
      { snapshot: report.snapshot, note: body.note, changeCount },
      percent,
      user,
    );
    if (report.exerciseIds.length) {
      await this.ds
        .getRepository(ExerciseEntity)
        .update({ id: In(report.exerciseIds) }, { status: 'PUBLISHED' });
    }
    await this.audit.log(
      user,
      'UPDATE',
      'LearnCourse',
      courseId,
      `Xuất bản "${report.snapshot.course.title}" bản ${version.version}`,
      { changeCount, rolloutPercent: version.rolloutPercent },
    );
    return version;
  }

  async pagination({ skip = 0, take = 20, where }: PaginationDto<{ courseId?: string }>) {
    const [rows, total] = await this.versions().findAndCount({
      where: where?.courseId ? { courseId: where.courseId } : {},
      order: { publishedAt: 'DESC' },
      skip,
      take: Math.min(take || 20, 100),
    });
    return { data: rows.map(row => this.view(row)), total };
  }

  private async version(id: string) {
    const row = await this.versions().findOneBy({ id });
    if (!row) throw new NotFoundException('Không tìm thấy bản phát hành');
    return row;
  }

  /** Quay lại bản cũ bằng cách phát hành lại ảnh chụp của nó, lịch sử không bị sửa. */
  @DefTransaction()
  async restore(id: string, user: UserDto) {
    const row = await this.version(id);
    const version = await this.release(
      row.courseId,
      {
        snapshot: await this.snapshots.load(id),
        note: `Khôi phục từ bản ${row.versionNo}`,
        changeCount: 0,
      },
      100,
      user,
    );
    await this.audit.log(user, 'UPDATE', 'LearnCourse', row.courseId, version.summary);
    return version;
  }

  @DefTransaction()
  async rollout(id: string, value: number, user: UserDto) {
    const percent = this.percent(value);
    const row = await this.version(id);
    if (row.status !== 'ROLLOUT') {
      throw new BusinessException('Chỉ đổi được tỷ lệ của bản đang mở thử');
    }
    if (percent === 100) {
      await this.versions().update(
        { courseId: row.courseId, status: 'LIVE' },
        { status: 'SUPERSEDED' },
      );
      row.status = 'LIVE';
    }
    row.rolloutPercent = percent;
    await this.versions().save(row);
    await this.audit.log(
      user,
      'UPDATE',
      'LearnCourse',
      row.courseId,
      `Mở bản ${row.versionNo} cho ${percent}% người học`,
    );
    return this.view(row);
  }
}
