import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { DataSource, LessThanOrEqual, MoreThan } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { ApiException } from '~/common/systems/exceptions';
import { BillingPlanEntity, EntitlementEntity, PlanLimits, UsageCounterEntity } from '~/entities';
import { addDays, localDate, startOfLocalDay } from '../helpers';
import { PlatformService } from './platform.service';

export type UsageMetric = 'aiExplain' | 'aiMessages' | 'pronunciation' | 'exams';

const LIMIT_KEY: Record<UsageMetric, keyof PlanLimits> = {
  aiExplain: 'aiExplainPerDay',
  aiMessages: 'aiChatPerDay',
  pronunciation: 'pronunciationPerDay',
  exams: 'mockExamsPerMonth',
};
const SOLD_METRICS: UsageMetric[] = ['aiMessages', 'exams'];
const MESSAGE: Record<UsageMetric, string> = {
  aiExplain: 'Bạn đã dùng hết lượt AI giải thích hôm nay',
  aiMessages: 'Bạn đã dùng hết lượt nhắn với AI hôm nay',
  pronunciation: 'Bạn đã dùng hết lượt chấm phát âm hôm nay',
  exams: 'Bạn đã dùng hết lượt thi thử tháng này',
};

/** Quyền lợi theo gói và số lượt đã dùng. */
@Injectable()
export class QuotaService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
  ) {}

  async activeEntitlement(userId: string): Promise<EntitlementEntity | null> {
    const now = new Date();
    const rows = await this.ds.getRepository(EntitlementEntity).find({
      where: { userId, isDeleted: false, startsAt: LessThanOrEqual(now), endsAt: MoreThan(now) },
      order: { endsAt: 'DESC' },
    });
    return rows.find(row => row.planCode === 'PRO') || rows[0] || null;
  }

  async planCode(userId: string): Promise<string> {
    return (await this.activeEntitlement(userId))?.planCode || 'FREE';
  }

  async limits(userId: string): Promise<PlanLimits> {
    const plan = await this.ds
      .getRepository(BillingPlanEntity)
      .findOneBy({ code: await this.planCode(userId) });
    return plan.limits;
  }

  private async period(userId: string, metric: UsageMetric) {
    const timezone = await this.platform.timezone(userId);
    const today = localDate(new Date(), timezone);
    if (metric !== 'exams') {
      return { key: today, resetsAt: startOfLocalDay(addDays(today, 1), timezone) };
    }
    const month = today.slice(0, 7);
    const next = addDays(`${month}-01`, 32).slice(0, 7);
    return { key: month, resetsAt: startOfLocalDay(`${next}-01`, timezone) };
  }

  async usage(userId: string, metric: UsageMetric) {
    const [limits, period] = await Promise.all([this.limits(userId), this.period(userId, metric)]);
    const row = await this.ds
      .getRepository(UsageCounterEntity)
      .findOneBy({ userId, metric, periodKey: period.key });
    // Khi chưa bán gói, không chặn những thứ người dùng v1 đang có (đề thi, trò chuyện AI).
    const isEnforced = !SOLD_METRICS.includes(metric) || (await this.platform.isOn('billing'));
    return {
      metric,
      used: row?.used || 0,
      limit: isEnforced ? (limits[LIMIT_KEY[metric]] as number | null) : null,
      resetsAt: period.resetsAt,
    };
  }

  /** Trừ một lượt, báo lỗi QUOTA_EXCEEDED nếu hết. Trả số lượt còn lại (null = không giới hạn). */
  async consume(userId: string, metric: UsageMetric): Promise<number | null> {
    const { limit, resetsAt } = await this.usage(userId, metric);
    const { key } = await this.period(userId, metric);
    // Cộng có điều kiện trong một câu lệnh để hai yêu cầu cùng lúc không vượt hạn mức.
    const rows = await this.ds.query(
      `INSERT INTO usage_counters ("userId", metric, "periodKey", used)
       SELECT $1::uuid, $2::varchar, $3::varchar, 1 WHERE $4::int IS NULL OR $4::int > 0
       ON CONFLICT ("userId", metric, "periodKey")
       DO UPDATE SET used = usage_counters.used + 1
       WHERE $4::int IS NULL OR usage_counters.used < $4::int
       RETURNING used`,
      [userId, metric, key, limit],
    );
    if (!rows.length) {
      throw new ApiException(MESSAGE[metric], HttpStatus.FORBIDDEN, {
        code: 'QUOTA_EXCEEDED',
        metric,
        limit,
        resetsAt,
      });
    }
    return limit === null ? null : Math.max(0, limit - rows[0].used);
  }

  /** Trả lại lượt khi dịch vụ bên ngoài lỗi. */
  async refund(userId: string, metric: UsageMetric) {
    const { key } = await this.period(userId, metric);
    await this.ds.query(
      `UPDATE usage_counters SET used = GREATEST(0, used - 1)
       WHERE "userId" = $1 AND metric = $2 AND "periodKey" = $3`,
      [userId, metric, key],
    );
  }
}
