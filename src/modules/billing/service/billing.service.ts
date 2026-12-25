import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { randomInt } from 'crypto';
import * as QRCode from 'qrcode';
import { DataSource, In } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import {
  BankTransactionEntity,
  BillingOrderEntity,
  BillingPlanEntity,
  EntitlementEntity,
} from '~/entities';
import {
  isBankConfigured,
  JobLockService,
  PlatformService,
  QuotaService,
} from '../../platform/service';
import { orderCodesIn, vietQrText } from './vietqr';

const CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const PAY_MINUTES = 30;

export type BankWebhook = {
  id?: number | string;
  transactionDate?: string;
  accountNumber?: string;
  content?: string;
  description?: string;
  transferType?: string;
  transferAmount?: number;
  referenceCode?: string;
};

@Injectable()
export class BillingService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
    private readonly quota: QuotaService,
    private readonly locks: JobLockService,
  ) {}

  private orders() {
    return this.ds.getRepository(BillingOrderEntity);
  }

  private log(order: BillingOrderEntity, text: string) {
    order.timeline = [...(order.timeline || []), { at: new Date().toISOString(), text }];
  }

  private planRows() {
    return this.ds
      .getRepository(BillingPlanEntity)
      .find({ where: { isDeleted: false }, order: { sortOrder: 'ASC' } });
  }

  async plans(user?: UserDto) {
    const [rows, settings, isOpen] = await Promise.all([
      this.planRows(),
      this.platform.settings(),
      this.platform.isOn('billing', user),
    ]);
    const canPay = isOpen && isBankConfigured(settings);
    return rows.map(row => {
      const priced = !row.effectiveFrom || row.effectiveFrom <= new Date();
      const priceMonthly = priced ? (row.priceMonth ?? null) : null;
      const priceYearly = priced ? (row.priceYear ?? null) : null;
      return {
        code: row.code,
        name: row.name,
        tagline: row.tagline || '',
        priceMonthly,
        priceYearly,
        yearDiscountPercent: row.yearDiscountPercent ?? null,
        purchasable: row.code !== 'FREE' && canPay && Boolean(priceMonthly || priceYearly),
        quotas: {
          aiExplainPerDay: row.limits.aiExplainPerDay,
          aiMessagesPerDay: row.limits.aiChatPerDay,
          pronunciationPerDay: row.limits.pronunciationPerDay,
          examsPerMonth: row.limits.mockExamsPerMonth,
          ads: row.limits.ads,
          offline: row.limits.offline,
          detailedReport: row.limits.detailedReport,
        },
      };
    });
  }

  async me(userId: string) {
    const entitlement = await this.quota.activeEntitlement(userId);
    const usage = await Promise.all(
      (['aiExplain', 'aiMessages', 'pronunciation', 'exams'] as const).map(metric =>
        this.quota.usage(userId, metric),
      ),
    );
    if (!entitlement) return { plan: 'FREE', usage };
    const order = entitlement.orderId
      ? await this.orders().findOneBy({ id: entitlement.orderId })
      : null;
    return {
      plan: entitlement.planCode,
      periodMonths: order?.months,
      validUntil: entitlement.endsAt,
      daysLeft: Math.max(0, Math.ceil((entitlement.endsAt.getTime() - Date.now()) / 86400000)),
      usage,
    };
  }

  private async newCode(): Promise<string> {
    for (let i = 0; i < 20; i++) {
      const code = `LA${Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('')}`;
      if (!(await this.orders().existsBy({ code }))) return code;
    }
    throw new BusinessException('Chưa tạo được mã đơn, bạn thử lại nhé');
  }

  private deadline() {
    return new Date(Date.now() + PAY_MINUTES * 60000);
  }

  async view(order: BillingOrderEntity) {
    const waiting = ['PENDING', 'REVIEW'].includes(order.status);
    const { bank } = await this.platform.settings();
    return {
      id: order.id,
      code: order.code,
      plan: order.planCode,
      months: order.months,
      amount: order.amount,
      status: order.status,
      reason: order.reason || undefined,
      expiresAt: order.expiresAt,
      createdAt: order.createdAt,
      paidAt: order.paidAt || undefined,
      validUntil: order.validUntil || undefined,
      bank: waiting ? await this.bankView(bank, order) : undefined,
    };
  }

  private async bankView(bank: Record<string, string>, order: BillingOrderEntity) {
    const qrText = vietQrText({
      bankBin: bank.bankBin,
      accountNumber: bank.accountNumber,
      amount: order.amount,
      content: order.code,
    });
    return {
      bankName: bank.bankName,
      bankBin: bank.bankBin,
      accountNumber: bank.accountNumber,
      accountName: bank.accountName,
      content: order.code,
      qrText,
      qrImageUrl: await QRCode.toDataURL(qrText, { margin: 1, width: 480 }),
    };
  }

  @DefTransaction()
  async createOrder(user: UserDto, planCode: string, months: number) {
    const plan = (await this.plans(user)).find(item => item.code === planCode);
    const amount = months === 12 ? plan?.priceYearly : plan?.priceMonthly;
    if (!plan?.purchasable || !amount) {
      throw new BusinessException('Gói này chưa mở bán', -1, { code: 'PLAN_NOT_FOR_SALE' });
    }
    await this.ds.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`billing:${user.id}`]);
    const open = await this.orders().findBy({ userId: user.id, status: 'PENDING' });
    const same = open.find(
      row =>
        row.planCode === planCode &&
        row.months === months &&
        row.amount === amount &&
        row.expiresAt > new Date(),
    );
    if (same) return this.view(same);
    for (const row of open) {
      row.status = 'CANCELLED';
      this.log(row, 'Thay bằng đơn mới');
      await this.orders().save(row);
    }
    const order = this.orders().create({
      code: await this.newCode(),
      userId: user.id,
      planCode,
      months,
      amount,
      expiresAt: this.deadline(),
      createdBy: user.id,
    });
    this.log(order, 'Tạo đơn');
    return this.view(await this.orders().save(order));
  }

  private async owned(userId: string, id: string) {
    const order = await this.orders().findOneBy({ id, userId });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');
    if (order.status === 'PENDING' && order.expiresAt < new Date()) {
      order.status = 'EXPIRED';
      this.log(order, 'Hết hạn thanh toán');
      await this.orders().save(order);
    }
    return order;
  }

  async order(userId: string, id: string) {
    return this.view(await this.owned(userId, id));
  }

  async myOrders(userId: string) {
    const rows = await this.orders().find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return Promise.all(
      rows.map(async row => {
        const { bank: _bank, ...order } = await this.view(row);
        return order;
      }),
    );
  }

  async renewCode(user: UserDto, id: string) {
    const order = await this.owned(user.id, id);
    if (order.status !== 'EXPIRED') throw new BusinessException('Đơn này chưa hết hạn');
    return this.createOrder(user, order.planCode, order.months);
  }

  async claimPaid(userId: string, id: string) {
    const order = await this.owned(userId, id);
    if (!['PENDING', 'EXPIRED'].includes(order.status)) return this.view(order);
    order.status = 'REVIEW';
    order.reason = 'Người dùng báo đã chuyển khoản, chờ đối chiếu';
    this.log(order, 'Người dùng báo đã chuyển khoản');
    return this.view(await this.orders().save(order));
  }

  /** Kích hoạt gói. Khóa dòng đơn để webhook và quản trị viên không kích hoạt hai lần. */
  @DefTransaction()
  async markPaid(orderId: string, note: string, actorId?: string): Promise<BillingOrderEntity> {
    await this.ds.query('SELECT id FROM billing_orders WHERE id = $1 FOR UPDATE', [orderId]);
    const order = await this.orders().findOneBy({ id: orderId });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');
    if (order.status === 'PAID') return order;
    if (order.status === 'REFUNDED') throw new BusinessException('Đơn đã hoàn tiền');
    const entitlement = await this.extend(order.userId, order.planCode, {
      months: order.months,
      source: 'ORDER',
      orderId: order.id,
      actorId,
    });
    order.status = 'PAID';
    order.reason = null;
    order.paidAt = new Date();
    order.validUntil = entitlement.endsAt;
    order.updatedBy = actorId;
    this.log(order, note);
    await this.orders().save(order);
    await this.platform.notify(
      order.userId,
      'billing_paid',
      'Gói của bạn đã được kích hoạt',
      `Đơn ${order.code} đã thanh toán.`,
      `/billing/orders/${order.id}`,
    );
    return order;
  }

  /** Nối tiếp hạn của gói cùng loại đang dùng. */
  async extend(
    userId: string,
    planCode: string,
    input: {
      months?: number;
      days?: number;
      source: 'ORDER' | 'GRANT';
      orderId?: string;
      reason?: string;
      actorId?: string;
    },
  ) {
    const repo = this.ds.getRepository(EntitlementEntity);
    const last = await repo.findOne({
      where: { userId, planCode, isDeleted: false },
      order: { endsAt: 'DESC' },
    });
    const startsAt = last && last.endsAt > new Date() ? last.endsAt : new Date();
    const endsAt = input.months
      ? addMonths(startsAt, input.months)
      : new Date(startsAt.getTime() + (input.days || 0) * 86400000);
    return repo.save(
      repo.create({
        userId,
        planCode,
        startsAt,
        endsAt,
        source: input.source,
        orderId: input.orderId,
        reason: input.reason,
        createdBy: input.actorId || userId,
      }),
    );
  }

  /** Nhận báo có từ ngân hàng. Mỗi giao dịch chỉ xử lý một lần. */
  @DefTransaction()
  async receive(body: BankWebhook) {
    if (String(body.transferType || 'in').toLowerCase() !== 'in') return { ignored: 'not_in' };
    const amount = Math.round(Number(body.transferAmount));
    const externalId = String(body.id ?? body.referenceCode ?? '').slice(0, 100);
    if (!externalId || !(amount > 0))
      throw new BusinessException('Giao dịch thiếu mã hoặc số tiền');
    const { bank } = await this.platform.settings();
    if (body.accountNumber && bank.accountNumber && body.accountNumber !== bank.accountNumber) {
      return { ignored: 'other_account' };
    }
    const content = String(body.content || body.description || '');
    const repo = this.ds.getRepository(BankTransactionEntity);
    const inserted = await repo
      .createQueryBuilder()
      .insert()
      .values({
        externalId,
        amount,
        content,
        transferredAt: parseBankTime(body.transactionDate),
        raw: body as any,
      })
      .orIgnore()
      .returning('id')
      .execute();
    const transactionId = inserted.raw[0]?.id;
    if (!transactionId) return { ignored: 'duplicate' };
    const codes = orderCodesIn(content);
    const order = codes.length
      ? await this.orders().findOne({ where: { code: In(codes) }, order: { createdAt: 'DESC' } })
      : null;
    // Đơn đã trả hoặc đã hoàn mà vẫn có tiền vào: để quản trị viên xử lý ở mục chưa khớp.
    if (!order || ['PAID', 'REFUNDED'].includes(order.status)) return { matched: false };
    await repo.update({ id: transactionId }, { orderId: order.id });
    if (order.amount !== amount) {
      order.status = 'REVIEW';
      order.reason = `Số tiền nhận ${amount.toLocaleString('vi-VN')}đ, cần ${order.amount.toLocaleString('vi-VN')}đ`;
      this.log(order, order.reason);
      await this.orders().save(order);
      return { matched: true, review: true };
    }
    await this.markPaid(order.id, 'Ngân hàng báo đã nhận đủ tiền');
    return { matched: true };
  }

  @Cron('*/5 * * * *')
  expire() {
    return this.locks.run('billing-expire', () =>
      this.ds.query(
        `UPDATE billing_orders SET status = 'EXPIRED',
           timeline = timeline || jsonb_build_array(jsonb_build_object('at', now(), 'text', 'Hết hạn thanh toán'))
         WHERE status = 'PENDING' AND "expiresAt" < now()`,
      ),
    );
  }

  /** Nhắc một lần khi gói còn ba ngày. */
  @Cron('0 9 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  remindExpiring() {
    return this.locks.run('billing-remind', async () => {
      const rows = await this.ds.query(
        `SELECT "userId", "planCode", max("endsAt") AS "endsAt" FROM entitlements
         WHERE "isDeleted" = false GROUP BY 1, 2
         HAVING max("endsAt") >= now() + interval '2 days' AND max("endsAt") < now() + interval '3 days'`,
      );
      for (const row of rows) {
        await this.platform.notify(
          row.userId,
          'billing_expiring',
          'Gói của bạn sắp hết hạn',
          `Gói ${row.planCode} còn 3 ngày. Bạn có thể gia hạn để không bị gián đoạn.`,
          '/billing',
        );
      }
    });
  }

  // ---------- Quản trị ----------

  async adminOrders({ skip = 0, take = 20, where = {} }: PaginationDto<any>) {
    const query = this.ds
      .createQueryBuilder()
      .from('billing_orders', 'o')
      .leftJoin('user_profiles', 'p', 'p."userId" = o."userId"')
      .leftJoin('billing_plans', 'b', 'b.code = o."planCode"');
    if (where?.status) query.andWhere('o.status = :status', { status: where.status });
    if (where?.planCode) query.andWhere('o."planCode" = :plan', { plan: where.planCode });
    if (where?.userId) query.andWhere('o."userId" = :userId', { userId: where.userId });
    if (where?.from) query.andWhere('o."createdAt" >= :from', { from: where.from });
    if (where?.to) query.andWhere(`o."createdAt" < :to::timestamptz`, { to: where.to });
    if (where?.keyword) {
      query.andWhere('(o.code ILIKE :kw OR p."fullName" ILIKE :kw)', { kw: `%${where.keyword}%` });
    }
    const total = await query.getCount();
    const data = await query
      .select([
        'o.id AS id',
        'o.code AS code',
        'o."userId" AS "userId"',
        `COALESCE(p."fullName", 'Người học') AS "userName"`,
        'o."planCode" AS "planCode"',
        'b.name AS "planName"',
        'o.months AS months',
        'o.amount AS amount',
        'o.status AS status',
        'o.reason AS reason',
        'o."createdAt" AS "createdAt"',
      ])
      .orderBy('o."createdAt"', 'DESC')
      .offset(skip)
      .limit(Math.min(take || 20, 200))
      .getRawMany();
    return { data, total };
  }

  async summary() {
    const [row] = await this.ds.query(
      `SELECT count(*) FILTER (WHERE status = 'PAID')::int AS paid,
         count(*) FILTER (WHERE status = 'REVIEW')::int AS review,
         COALESCE(sum(amount) FILTER (WHERE status = 'PAID' AND "paidAt" > now() - interval '30 days'), 0)::int AS "revenue30d"
       FROM billing_orders`,
    );
    return row;
  }

  async adminOrder(id: string) {
    const page = await this.ds.query(
      `SELECT o.*, COALESCE(p."fullName", 'Người học') AS "userName", b.name AS "planName"
       FROM billing_orders o LEFT JOIN user_profiles p ON p."userId" = o."userId"
       LEFT JOIN billing_plans b ON b.code = o."planCode" WHERE o.id = $1`,
      [id],
    );
    if (!page.length) throw new NotFoundException('Không tìm thấy đơn hàng');
    const list = (condition: string, params: unknown[]) =>
      this.ds.query(
        `SELECT id, "transferredAt" AS at, amount, content FROM bank_transactions
         WHERE ${condition} ORDER BY "transferredAt" DESC LIMIT 50`,
        params,
      );
    const order = page[0];
    const [transactions, unmatchedTransactions] = await Promise.all([
      list('"orderId" = $1', [id]),
      list('"orderId" IS NULL AND "transferredAt" >= $1::timestamptz - interval \'1 day\'', [
        order.createdAt,
      ]),
    ]);
    return { ...order, transactions, unmatchedTransactions };
  }

  @DefTransaction()
  async match(id: string, transactionId: string, reason: string, actorId: string) {
    const updated = await this.ds
      .createQueryBuilder()
      .update(BankTransactionEntity)
      .set({ orderId: id, updatedBy: actorId })
      .where('id = :transactionId AND "orderId" IS NULL', { transactionId })
      .execute();
    if (!updated.affected) throw new BusinessException('Giao dịch này đã khớp với đơn khác');
    await this.markPaid(id, `Khớp tay: ${reason || 'không ghi lý do'}`, actorId);
    return this.adminOrder(id);
  }

  async activate(id: string, reason: string, actorId: string) {
    await this.markPaid(id, `Kích hoạt tay: ${reason}`, actorId);
    return this.adminOrder(id);
  }

  /** Đánh dấu hoàn tiền và thu lại gói. Việc chuyển tiền do quản trị viên làm ở ngân hàng. */
  @DefTransaction()
  async refund(id: string, reason: string, actorId: string) {
    await this.ds.query('SELECT id FROM billing_orders WHERE id = $1 FOR UPDATE', [id]);
    const order = await this.orders().findOneBy({ id });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');
    if (order.status !== 'PAID') throw new BusinessException('Chỉ hoàn được đơn đã thanh toán');
    order.status = 'REFUNDED';
    order.reason = reason;
    order.updatedBy = actorId;
    this.log(order, `Hoàn tiền: ${reason}`);
    await this.orders().save(order);
    await this.ds
      .getRepository(EntitlementEntity)
      .update({ orderId: id }, { isDeleted: true, deletedAt: new Date(), deletedBy: actorId });
    return this.adminOrder(id);
  }

  async adminPlans() {
    const rows = await this.planRows();
    return rows.map(row => ({
      code: row.code,
      name: row.name,
      tagline: row.tagline,
      priceMonth: row.priceMonth ?? null,
      priceYear: row.priceYear ?? null,
      yearDiscountPercent: row.yearDiscountPercent ?? null,
      effectiveFrom: row.effectiveFrom ?? null,
      limits: row.limits,
    }));
  }

  async updatePlan(code: string, patch: Record<string, any>, actorId: string) {
    const repo = this.ds.getRepository(BillingPlanEntity);
    const row = await repo.findOneBy({ code });
    if (!row) throw new NotFoundException('Không tìm thấy gói');
    const money = ['priceMonth', 'priceYear', 'yearDiscountPercent'] as const;
    for (const key of money) {
      if (patch[key] === undefined) continue;
      const value = patch[key] === null || patch[key] === '' ? null : Number(patch[key]);
      if (value !== null && (!Number.isInteger(value) || value < 0 || value > 2e9)) {
        throw new BusinessException('Giá phải là số nguyên không âm');
      }
      if (key === 'yearDiscountPercent' && value > 100) {
        throw new BusinessException('Phần trăm giảm phải từ 0 đến 100');
      }
      row[key] = value;
    }
    if (code === 'FREE') row.priceMonth = row.priceYear = null;
    for (const key of ['name', 'tagline'] as const) {
      if (patch[key] !== undefined) row[key] = String(patch[key]).slice(0, 100);
    }
    if (patch.effectiveFrom !== undefined) {
      row.effectiveFrom = patch.effectiveFrom ? new Date(patch.effectiveFrom) : null;
    }
    const limits: Record<string, any> = { ...row.limits };
    for (const [key, value] of Object.entries(patch.limits || {})) {
      if (!(key in limits)) continue;
      const isFlag = ['ads', 'offline', 'detailedReport'].includes(key);
      const ok = isFlag
        ? typeof value === 'boolean'
        : value === null || (Number.isInteger(value) && Number(value) >= 0);
      if (!ok) throw new BusinessException(`Hạn mức ${key} không hợp lệ`);
      limits[key] = value;
    }
    row.limits = limits as BillingPlanEntity['limits'];
    row.updatedBy = actorId;
    await repo.save(row);
    return (await this.adminPlans()).find(item => item.code === code);
  }
}

/** Cộng tháng theo lịch, 31/01 + 1 tháng = ngày cuối tháng 2. */
export function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return next;
}

/** Giờ ngân hàng không kèm múi giờ nên hiểu là giờ Việt Nam. */
function parseBankTime(value?: string): Date {
  const text = String(value || '').trim();
  const isLocal = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(text);
  const date = new Date(isLocal ? `${text.replace(' ', 'T')}+07:00` : text);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}
