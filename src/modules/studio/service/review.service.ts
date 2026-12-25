import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import {
  ContentReportEntity,
  ContentReviewEntity,
  ExerciseEntity,
  GradedStoryEntity,
  LearnCourseEntity,
} from '~/entities';
import { compileExercise, validatePayload } from '../../exercise/core';
import { PeopleService } from '../../engagement/service';
import { SnapshotService } from '../../learn/service';
import { unitsOf } from '../../learn/service/snapshot.types';
import { toPinyin } from '../../lexicon/service';
import { AuditService, PlatformService } from '../../platform/service';

const OPEN = ['PENDING', 'REPORTED'];

@Injectable()
export class ReviewService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly people: PeopleService,
    private readonly snapshots: SnapshotService,
    private readonly audit: AuditService,
    private readonly platform: PlatformService,
  ) {}

  private repo() {
    return this.ds.getRepository(ContentReviewEntity);
  }

  private async rows(list: ContentReviewEntity[]) {
    const people = await this.people.map(list.map(row => row.submittedById));
    return list.map(row => ({
      id: row.id,
      title: row.title,
      targetType: row.targetType,
      targetId: row.targetId,
      courseId: row.courseId,
      exerciseType: row.exerciseType,
      location: row.location,
      source: row.source,
      status: row.status,
      submittedById: row.submittedById,
      // Người học báo lỗi: không cần lộ tên cho biên tập viên.
      submittedBy: row.source === 'LEARNER' ? 'Người học' : people.get(row.submittedById)?.name,
      submittedAt: row.submittedAt,
    }));
  }

  async pagination({ skip = 0, take = 20, where = {} }: PaginationDto<any>) {
    const filter: Record<string, any> = { isDeleted: false };
    for (const key of ['status', 'courseId', 'source', 'submittedById', 'targetType']) {
      if (where?.[key]) filter[key] = where[key];
    }
    const [list, total] = await this.repo().findAndCount({
      where: filter,
      order: { submittedAt: OPEN.includes(filter.status) ? 'ASC' : 'DESC' },
      skip,
      take: Math.min(take || 20, 200),
    });
    return { data: await this.rows(list), total };
  }

  async counts() {
    const rows = await this.ds.query(
      `SELECT status, count(*)::int AS count FROM content_reviews WHERE "isDeleted" = false GROUP BY 1`,
    );
    const counts = { PENDING: 0, CHANGES_REQUESTED: 0, APPROVED: 0, REPORTED: 0 };
    for (const row of rows) counts[row.status] = row.count;
    return counts;
  }

  private async find(id: string) {
    const row = await this.repo().findOneBy({ id, isDeleted: false });
    if (!row) throw new NotFoundException('Không tìm thấy mục cần duyệt');
    return row;
  }

  /** Người soạn không tự duyệt bài của mình, trừ quản trị viên toàn quyền. */
  private mayApprove(row: ContentReviewEntity, user: UserDto) {
    return row.source === 'LEARNER' || user.isAdmin || row.submittedById !== user.id;
  }

  private async published(row: ContentReviewEntity) {
    if (row.targetType !== 'exercise' || !row.courseId) return null;
    const live = await this.snapshots.versionFor(row.courseId);
    if (!live) return null;
    return (
      unitsOf(await this.snapshots.load(live.id))
        .flatMap(unit => unit.lessons)
        .flatMap(lesson => lesson.exercises)
        .find(exercise => exercise.id === row.targetId) || null
    );
  }

  async detail(id: string, user: UserDto) {
    const row = await this.find(id);
    const [view] = await this.rows([row]);
    const queue = await this.repo().find({
      where: { status: row.status, isDeleted: false },
      order: { submittedAt: 'ASC' },
      select: { id: true },
      take: 1000,
    });
    const index = queue.findIndex(item => item.id === id);
    const checks: { key: string; ok: boolean; message: string }[] = [];
    let current: any = null;
    let preview: any = null;
    let reports: any[] = [];
    if (row.targetType === 'exercise') {
      const exercise = await this.ds.getRepository(ExerciseEntity).findOneBy({ id: row.targetId });
      const course = await this.ds
        .getRepository(LearnCourseEntity)
        .findOneBy({ id: exercise.courseId });
      current = exercise;
      const issues = validatePayload(exercise.type, exercise.payload);
      if (!issues.length) {
        preview = compileExercise(
          { ...exercise, id: exercise.id as string },
          { toLang: course.toLang as 'en' | 'zh-Hans', reading: toPinyin },
        );
      }
      checks.push(
        { key: 'schema', ok: !issues.length, message: issues[0]?.message || 'Đúng cấu trúc' },
        {
          key: 'items',
          ok: exercise.itemIds.length > 0,
          message: exercise.itemIds.length ? 'Đã gắn mục kiến thức' : 'Chưa gắn mục kiến thức',
        },
        {
          key: 'explanation',
          ok: Boolean(exercise.explanationVi),
          message: exercise.explanationVi ? 'Có lời giải thích' : 'Chưa có lời giải thích',
        },
      );
      reports = await this.ds.getRepository(ContentReportEntity).find({
        where: { exerciseId: row.targetId, status: 'OPEN' },
        order: { createdAt: 'DESC' },
        take: 20,
        select: { id: true, reason: true, note: true, answer: true as any, createdAt: true },
      });
    } else if (row.targetType === 'story') {
      const story = await this.ds.getRepository(GradedStoryEntity).findOneBy({ id: row.targetId });
      current = story;
      checks.push(
        {
          key: 'native',
          ok: Boolean(story.nativeApprovedAt),
          message: story.nativeApprovedAt ? 'Người bản ngữ đã xem' : 'Chưa có người bản ngữ xem',
        },
        {
          key: 'questions',
          ok: story.questions.length > 0,
          message: `${story.questions.length} câu hỏi`,
        },
      );
    }
    const blocked = checks.some(item => ['schema', 'native'].includes(item.key) && !item.ok);
    return {
      ...view,
      current,
      preview,
      published: await this.published(row),
      checks,
      reports,
      comments: row.comments,
      position: index + 1,
      total: queue.length,
      nextId: queue[index + 1]?.id || null,
      canApprove: OPEN.includes(row.status) && this.mayApprove(row, user) && !blocked,
    };
  }

  private addComment(row: ContentReviewEntity, body: string, user: UserDto) {
    row.comments = [
      ...(row.comments || []),
      {
        author: user.fullName || user.name || user.username || 'Quản trị viên',
        authorId: user.id,
        body: String(body).slice(0, 2000),
        createdAt: new Date().toISOString(),
      },
    ];
  }

  async comment(id: string, body: string, user: UserDto) {
    if (!body?.trim()) throw new BusinessException('Nhận xét đang trống');
    const row = await this.find(id);
    this.addComment(row, body.trim(), user);
    await this.repo().save(row);
    return this.detail(id, user);
  }

  private async setTarget(row: ContentReviewEntity, status: string) {
    if (row.targetType === 'story') {
      await this.ds
        .getRepository(GradedStoryEntity)
        .update({ id: row.targetId }, { status: status === 'APPROVED' ? 'PUBLISHED' : status });
    } else {
      await this.ds.getRepository(ExerciseEntity).update({ id: row.targetId }, { status });
    }
  }

  @DefTransaction()
  async approve(id: string, user: UserDto) {
    const row = await this.find(id);
    if (!OPEN.includes(row.status)) throw new BusinessException('Mục này đã được xử lý');
    if (!this.mayApprove(row, user)) {
      throw new ForbiddenException('Bạn không thể tự duyệt nội dung mình soạn');
    }
    const detail = await this.detail(id, user);
    if (!detail.canApprove) {
      throw new BusinessException(
        detail.checks.find(item => ['schema', 'native'].includes(item.key) && !item.ok)?.message ||
          'Chưa duyệt được mục này',
      );
    }
    // Duyệt một báo cáo của người học nghĩa là câu vẫn đúng, chỉ khép báo cáo.
    if (row.status === 'REPORTED') await this.closeReports(row.targetId);
    else await this.setTarget(row, 'APPROVED');
    return this.finish(row, 'APPROVED', user);
  }

  @DefTransaction()
  async reject(id: string, comment: string, user: UserDto) {
    if (!comment?.trim()) throw new BusinessException('Cần ghi điều phải sửa');
    const row = await this.find(id);
    if (!OPEN.includes(row.status)) throw new BusinessException('Mục này đã được xử lý');
    this.addComment(row, comment.trim(), user);
    await this.setTarget(row, 'CHANGES_REQUESTED');
    if (row.status === 'REPORTED') await this.closeReports(row.targetId);
    const result = await this.finish(row, 'CHANGES_REQUESTED', user);
    if (row.source !== 'LEARNER' && row.submittedById && row.submittedById !== user.id) {
      await this.platform.notify(
        row.submittedById,
        'content_review',
        'Nội dung cần sửa',
        `${row.title}: ${comment.trim().slice(0, 200)}`,
      );
    }
    return result;
  }

  private closeReports(exerciseId: string) {
    return this.ds
      .getRepository(ContentReportEntity)
      .update({ exerciseId, status: 'OPEN' }, { status: 'RESOLVED' });
  }

  private async finish(row: ContentReviewEntity, status: string, user: UserDto) {
    row.status = status;
    row.reviewedById = user.id;
    row.reviewedAt = new Date();
    await this.repo().save(row);
    await this.audit.log(
      user,
      'UPDATE',
      'ContentReview',
      row.targetId,
      `${status === 'APPROVED' ? 'Duyệt' : 'Yêu cầu sửa'}: ${row.title}`,
    );
    const [view] = await this.rows([row]);
    return view;
  }

  /** Xác nhận người bản ngữ đã đọc truyện. */
  async nativeApprove(id: string, user: UserDto) {
    const row = await this.find(id);
    if (row.targetType !== 'story') throw new BusinessException('Chỉ truyện mới cần bước này');
    await this.ds
      .getRepository(GradedStoryEntity)
      .update({ id: row.targetId }, { nativeApprovedAt: new Date(), updatedBy: user.id });
    this.addComment(row, 'Đã xác nhận người bản ngữ xem', user);
    await this.repo().save(row);
    return this.detail(id, user);
  }
}
