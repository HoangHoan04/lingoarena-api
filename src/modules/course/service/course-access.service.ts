import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { enumData } from '~/common/enums/base.enum';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { CourseEnrollmentEntity, CourseEntity, UserEntity } from '~/entities';
import { AuditService, PlatformService } from '../../platform/service';
import { FilterEnrollmentDto, GrantCourseDto } from '../dto';

/** Quản trị mở hoặc thu quyền học một khóa, ví dụ sau khi nhận chuyển khoản cho khóa có giá. */
@Injectable()
export class CourseAccessService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly audit: AuditService,
    private readonly platform: PlatformService,
  ) {}

  async pagination(body: PaginationDto<FilterEnrollmentDto>) {
    const { skip = 0, take = 20, where = {} as FilterEnrollmentDto } = body;
    const keyword = where.keyword?.trim();
    const params = [where.courseId || null, where.userId || null, keyword ? `%${keyword}%` : null];
    const from = `FROM course_enrollments e JOIN courses c ON c.id = e."courseId"
      JOIN users u ON u.id = e."userId" LEFT JOIN user_profiles p ON p."userId" = u.id
      WHERE e."isDeleted" = false AND ($1::uuid IS NULL OR e."courseId" = $1) AND ($2::uuid IS NULL OR e."userId" = $2)
        AND ($3::text IS NULL OR u.email ILIKE $3 OR u.username ILIKE $3 OR p."fullName" ILIKE $3 OR c.title ILIKE $3)`;
    const [data, [{ total }]] = await Promise.all([
      this.ds.query(
        `SELECT e.id, e.status, e."sourceType", e."enrolledAt", e."completedAt",
           json_build_object('id', c.id, 'title', c.title, 'price', c.price) AS course,
           json_build_object('id', u.id, 'username', u.username, 'fullName', COALESCE(NULLIF(p."fullName", ''), p."displayName")) AS "user"
         ${from} ORDER BY e."enrolledAt" DESC, e.id OFFSET $4 LIMIT $5`,
        [...params, skip, Math.min(take || 20, 100)],
      ),
      this.ds.query(`SELECT count(*)::int AS total ${from}`, params),
    ]);
    return { data, total };
  }

  async grant(dto: GrantCourseDto, actor: UserDto) {
    const [course, user] = await Promise.all([
      this.ds.getRepository(CourseEntity).findOneBy({ id: dto.courseId, isDeleted: false }),
      this.ds.getRepository(UserEntity).findOneBy({ id: dto.userId, isDeleted: false }),
    ]);
    if (!course) throw new NotFoundException('Không tìm thấy khóa học');
    if (!user) throw new NotFoundException('Không tìm thấy người học');
    const inserted = await this.ds.query(
      `INSERT INTO course_enrollments ("userId", "courseId", "sourceType", status, "createdBy")
       VALUES ($1::uuid, $2::uuid, $3, $4, $5)
       ON CONFLICT ("userId", "courseId") WHERE "isDeleted" = false DO NOTHING RETURNING id`,
      [
        user.id,
        course.id,
        enumData.ENTITLEMENT_SOURCE_TYPE.MANUAL_GRANT.code,
        enumData.ENROLLMENT_STATUS.ACTIVE.code,
        actor.id,
      ],
    );
    if (!inserted.length) throw new BusinessException('Người học đã có khóa này');
    const { id } = inserted[0];
    await this.ds.getRepository(CourseEntity).increment({ id: course.id }, 'enrollmentCount', 1);
    await this.audit.log(
      actor,
      'CREATE',
      'CourseEnrollmentEntity',
      id,
      `Mở khóa học "${course.title}": ${dto.reason}`,
      { userId: user.id, courseId: course.id },
    );
    await this.platform.notify(
      user.id,
      'course_granted',
      'Khóa học của bạn đã được mở',
      course.title,
      `/courses/${course.slug}`,
    );
    return { id };
  }

  async revoke(id: string, reason: string, actor: UserDto) {
    const repo = this.ds.getRepository(CourseEnrollmentEntity);
    const row = await repo.findOneBy({ id, isDeleted: false });
    if (!row) throw new NotFoundException('Không tìm thấy lượt ghi danh');
    await repo.update({ id }, { isDeleted: true, deletedAt: new Date(), deletedBy: actor.id });
    await this.ds.query(
      'UPDATE courses SET "enrollmentCount" = GREATEST(0, "enrollmentCount" - 1) WHERE id = $1',
      [row.courseId],
    );
    await this.audit.log(
      actor,
      'DELETE',
      'CourseEnrollmentEntity',
      id,
      `Thu quyền học khóa: ${reason}`,
      { userId: row.userId, courseId: row.courseId },
    );
    return { id };
  }
}
