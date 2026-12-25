import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { UserEntity, UserSessionEntity } from '~/entities';
import { AccountService } from '../../account/service';
import { AuthUserService } from '../../auth/service';
import { BillingService } from '../../billing/service';
import { AuditService, QuotaService } from '../../platform/service';
import { maskEmail } from './masking';

const ACTIVE_PLAN = `COALESCE((SELECT e."planCode" FROM entitlements e
  WHERE e."userId" = u.id AND e."isDeleted" = false AND e."startsAt" <= now() AND e."endsAt" > now()
  ORDER BY e."planCode" = 'PRO' DESC, e."endsAt" DESC LIMIT 1), 'FREE')`;
const LAST_ACTIVE = `GREATEST(u."lastLoginAt",
  (SELECT max(s."lastActivityAt") FROM user_sessions s WHERE s."userId" = u.id))`;
const NAME = `COALESCE(NULLIF(p."displayName", ''), p."fullName", 'Người học')`;

/** Tra cứu và xử lý tài khoản người dùng. Email luôn che, xem đầy đủ thì ghi nhật ký. */
@Injectable()
export class AdminUserService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly audit: AuditService,
    private readonly accounts: AccountService,
    private readonly auth: AuthUserService,
    private readonly billing: BillingService,
    private readonly quota: QuotaService,
  ) {}

  async pagination({ skip = 0, take = 20, where = {} }: PaginationDto<any>) {
    const params: unknown[] = [];
    const conditions = ['u."isDeleted" = false'];
    const add = (condition: string, value: unknown) => {
      params.push(value);
      conditions.push(condition.replaceAll('?', `$${params.length}`));
    };
    if (where?.keyword) {
      add(
        `(la_unaccent(${NAME}) LIKE la_unaccent(?) OR u.email ILIKE ? OR u.username ILIKE ?)`,
        `%${String(where.keyword).trim()}%`,
      );
    }
    if (where?.role) {
      add(
        `EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur."roleId"
         WHERE ur."userId" = u.id AND ur."isDeleted" = false AND r.code = ?)`,
        where.role,
      );
    }
    if (where?.plan) add(`${ACTIVE_PLAN} = ?`, where.plan);
    if (where?.status === 'SUSPENDED') conditions.push('u."suspendedAt" IS NOT NULL');
    if (where?.status === 'ACTIVE') conditions.push('u."suspendedAt" IS NULL');
    const from = `FROM users u LEFT JOIN user_profiles p ON p."userId" = u.id AND p."isDeleted" = false
      WHERE ${conditions.join(' AND ')}`;
    const [[count], rows] = await Promise.all([
      this.ds.query(`SELECT count(*)::int AS n ${from}`, params),
      this.ds.query(
        `SELECT u.id, ${NAME} AS "fullName", u.username, u.email, u."isAdmin", p."avatarUrl", u."createdAt",
           ${ACTIVE_PLAN} AS plan, ${LAST_ACTIVE} AS "lastActiveAt",
           CASE WHEN u."suspendedAt" IS NULL THEN 'ACTIVE' ELSE 'SUSPENDED' END AS status,
           COALESCE((SELECT json_agg(json_build_object('id', r.id, 'code', r.code, 'name', r.name) ORDER BY r.name)
             FROM user_roles ur JOIN roles r ON r.id = ur."roleId" AND r."isDeleted" = false
             WHERE ur."userId" = u.id AND ur."isDeleted" = false), '[]'::json) AS roles
         ${from} ORDER BY u."createdAt" DESC, u.id OFFSET ${Number(skip) || 0} LIMIT ${Math.min(Number(take) || 20, 200)}`,
        params,
      ),
    ]);
    return {
      total: count.n,
      data: rows.map(({ email, username, ...row }: any) => ({
        ...row,
        username: username?.includes('@') ? maskEmail(username) : username,
        emailMasked: maskEmail(email),
      })),
    };
  }

  private async find(id: string): Promise<UserEntity> {
    const user = await this.ds
      .getRepository(UserEntity)
      .findOne({ where: { id, isDeleted: false }, relations: { profile: true } });
    if (!user) throw new NotFoundException('Không tìm thấy người dùng');
    return user;
  }

  /** Tài khoản quản trị toàn quyền không thể bị khóa hay xóa từ màn hình này. */
  private async findLearner(id: string): Promise<UserEntity> {
    const user = await this.find(id);
    if (user.isAdmin) throw new BusinessException('Không thao tác được với tài khoản quản trị');
    return user;
  }

  async detail(id: string) {
    const user = await this.find(id);
    const [stats, plan, [extra], roles, oauth, [organization], orders] = await Promise.all([
      this.accounts.stats({ id } as UserDto),
      this.quota.activeEntitlement(id),
      this.ds.query(
        `SELECT ${LAST_ACTIVE} AS "lastActiveAt",
           (SELECT round(100.0 * count(*) FILTER (WHERE correct) / NULLIF(count(*), 0))::int
            FROM answer_events a WHERE a."userId" = u.id AND a.attempt = 1 AND NOT a."isSkipped") AS accuracy
         FROM users u WHERE u.id = $1`,
        [id],
      ),
      this.ds.query(
        `SELECT r.id, r.code, r.name FROM user_roles ur JOIN roles r ON r.id = ur."roleId"
         WHERE ur."userId" = $1 AND ur."isDeleted" = false AND r."isDeleted" = false ORDER BY r.name`,
        [id],
      ),
      this.ds.query(`SELECT DISTINCT provider FROM oauth_accounts WHERE "userId" = $1`, [id]),
      this.ds.query(
        `SELECT o.id, o.name FROM organization_members m JOIN organizations o ON o.id = m."organizationId"
         WHERE m."userId" = $1 AND m."isDeleted" = false AND o."isDeleted" = false LIMIT 1`,
        [id],
      ),
      this.ds.query(
        `SELECT o.id, o.code, o."planCode", b.name AS "planName", o.months, o.amount, o.status, o."createdAt"
         FROM billing_orders o LEFT JOIN billing_plans b ON b.code = o."planCode"
         WHERE o."userId" = $1 ORDER BY o."createdAt" DESC LIMIT 20`,
        [id],
      ),
    ]);
    return {
      id,
      fullName: stats.person.name,
      username: stats.person.username,
      avatarUrl: stats.person.avatarUrl,
      emailMasked: maskEmail(user.email),
      isAdmin: user.isAdmin,
      plan: plan?.planCode || 'FREE',
      planValidUntil: plan?.endsAt || null,
      status: user.suspendedAt ? 'SUSPENDED' : 'ACTIVE',
      suspendedReason: user.suspendedReason || null,
      createdAt: user.createdAt,
      lastActiveAt: extra.lastActiveAt,
      roles,
      loginMethods: [
        ...(user.passwordHash ? ['EMAIL'] : []),
        ...oauth.map((row: any) => String(row.provider).toUpperCase()),
      ],
      organization: organization || null,
      stats: {
        streak: stats.streak,
        xp: stats.totalXp,
        itemsLearned: stats.wordsLearned,
        accuracy: extra.accuracy,
      },
      courses: stats.courses.map((item: any) => ({
        courseId: item.course.id,
        name: item.course.name,
        toLang: item.course.toLang,
        position: item.currentUnit
          ? `${item.currentUnit.sectionLevel}, đơn vị ${item.currentUnit.order}`
          : 'Đã học hết',
        progress: item.unitCount ? item.completedUnits / item.unitCount : 0,
      })),
      orders,
    };
  }

  async email(id: string, actor: UserDto) {
    const user = await this.find(id);
    await this.audit.log(actor, 'VIEW', 'User', id, 'Xem email đầy đủ của người dùng');
    return { email: user.email };
  }

  async suspend(id: string, reason: string, actor: UserDto) {
    if (!reason?.trim()) throw new BusinessException('Cần ghi lý do tạm khóa');
    const user = await this.findLearner(id);
    if (user.id === actor.id) throw new BusinessException('Không thể tự khóa tài khoản của mình');
    await this.ds
      .getRepository(UserEntity)
      .update({ id }, { suspendedAt: new Date(), suspendedReason: reason.trim() });
    await this.ds.getRepository(UserSessionEntity).update({ userId: id }, { isRevoked: true });
    await this.audit.log(actor, 'UPDATE', 'User', id, `Tạm khóa tài khoản: ${reason.trim()}`);
    return this.detail(id);
  }

  async unsuspend(id: string, actor: UserDto) {
    await this.find(id);
    await this.ds
      .getRepository(UserEntity)
      .update({ id }, { suspendedAt: null, suspendedReason: null });
    await this.audit.log(actor, 'UPDATE', 'User', id, 'Mở khóa tài khoản');
    return this.detail(id);
  }

  async grantPlan(id: string, body: Record<string, any>, actor: UserDto) {
    const days = Number(body.days);
    if (!['PLUS', 'PRO'].includes(body.planCode)) throw new BusinessException('Gói không hợp lệ');
    if (!Number.isInteger(days) || days < 1 || days > 366) {
      throw new BusinessException('Số ngày tặng từ 1 đến 366');
    }
    if (!body.reason?.trim()) throw new BusinessException('Cần ghi lý do tặng');
    await this.find(id);
    await this.billing.extend(id, body.planCode, {
      days,
      source: 'GRANT',
      reason: body.reason.trim(),
      actorId: actor.id,
    });
    await this.audit.log(
      actor,
      'UPDATE',
      'User',
      id,
      `Tặng ${days} ngày ${body.planCode}: ${body.reason.trim()}`,
    );
    return this.detail(id);
  }

  async exportData(id: string, actor: UserDto) {
    await this.find(id);
    await this.audit.log(actor, 'VIEW', 'User', id, 'Xuất dữ liệu cá nhân theo yêu cầu');
    return this.accounts.export(id);
  }

  async remove(id: string, reason: string, actor: UserDto) {
    if (!reason?.trim()) throw new BusinessException('Cần ghi lý do xóa');
    await this.findLearner(id);
    if (id === actor.id) throw new BusinessException('Không thể tự xóa tài khoản của mình');
    await this.auth.anonymizeAccount(id);
    await this.audit.log(actor, 'DELETE', 'User', id, `Xóa theo yêu cầu: ${reason.trim()}`);
  }
}
