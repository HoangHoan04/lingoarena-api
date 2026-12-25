import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { UserDto } from '~/dto';
import { FriendActivityEntity, UserGamificationStatEntity } from '~/entities';
import { addDays, daysBetween, localDate, mondayOf } from '../../platform/helpers';
import { PlatformService } from '../../platform/service';
import { BadgeService } from './badge.service';
import { LeagueService } from './league.service';
import { QuestMetric, QuestService } from './quest.service';
import { WalletService } from './wallet.service';

export type StudyInput = {
  xp: number;
  reason: string;
  sourceType?: string;
  sourceId?: string;
  lessons?: number;
  minutes?: number;
  questions?: number;
  reviewed?: number;
  quests?: Partial<Record<QuestMetric, number>>;
};

/**
 * Nơi duy nhất cộng XP. Các hoạt động v1 (đấu trường, lộ trình) cũng đi qua đây nên cùng tính
 * vào chuỗi ngày, giải đấu và nhiệm vụ.
 */
@Injectable()
export class EngagementService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
    private readonly wallet: WalletService,
    private readonly league: LeagueService,
    private readonly quests: QuestService,
    private readonly badges: BadgeService,
  ) {}

  private async lockStats(userId: string): Promise<UserGamificationStatEntity> {
    await this.ds.query(
      `INSERT INTO user_gamification_stats ("userId", "createdBy") VALUES ($1::uuid, $2::varchar)
       ON CONFLICT DO NOTHING`,
      [userId, userId],
    );
    return this.ds.getRepository(UserGamificationStatEntity).findOne({
      where: { userId, isDeleted: false },
      lock: { mode: 'pessimistic_write' },
    });
  }

  /**
   * Đưa chuỗi ngày về đúng hiện tại: mỗi ngày bỏ lỡ tốn một lượt đóng băng; không đủ lượt
   * thì chuỗi về 0 và giữ nguyên số lượt còn lại.
   */
  @DefTransaction()
  async syncStreak(userId: string): Promise<UserGamificationStatEntity> {
    const stats = await this.lockStats(userId);
    const last = stats.lastActivityDate ? String(stats.lastActivityDate) : null;
    if (!last || !stats.currentStreakDays) return stats;
    const today = await this.platform.today(userId);
    const missed = daysBetween(last, today) - 1;
    if (missed <= 0) return stats;
    if (stats.freezeCredits >= missed) {
      stats.freezeCredits -= missed;
      for (let i = 1; i <= missed; i++) {
        await this.ds.query(
          `INSERT INTO user_daily_activities ("userId", "activityDate", "isFrozen", "streakCount", "createdBy")
           VALUES ($1::uuid, $2::date, true, $3, $4::varchar)
           ON CONFLICT ("userId", "activityDate") WHERE "isDeleted" = false DO UPDATE SET "isFrozen" = true`,
          [userId, addDays(last, i), stats.currentStreakDays, userId],
        );
      }
      stats.lastActivityDate = addDays(today, -1);
    } else {
      await this.wallet.ensure(userId);
      await this.ds.query(
        `UPDATE user_engagements SET "streakLost" = $2::jsonb, "lastMilestone" = 0 WHERE "userId" = $1`,
        [userId, JSON.stringify({ previous: stats.currentStreakDays, at: new Date() })],
      );
      stats.currentStreakDays = 0;
    }
    return this.ds.getRepository(UserGamificationStatEntity).save(stats);
  }

  /** Ghi nhận một hoạt động học: XP, ngày học, chuỗi, giải đấu, nhiệm vụ, huy hiệu. */
  @DefTransaction()
  async study(userId: string, input: StudyInput) {
    const stats = await this.syncStreak(userId);
    const profile = await this.wallet.ensure(userId);
    const timezone = await this.platform.timezone(userId);
    const today = localDate(new Date(), timezone);
    const settings = await this.platform.settings();
    const { learning, privacy } = await this.platform.userSettings(userId);

    const boosted = input.xp > 0 && profile.boostUntil && profile.boostUntil > new Date();
    const bonusXp = boosted ? input.xp : 0;
    const xp = input.xp + bonusXp;

    const [day] = await this.ds.query(
      `INSERT INTO user_daily_activities ("userId", "activityDate", "pointsEarned", "lessonsCompleted",
         "studyMinutes", "questionsAnswered", "vocabReviewed", "createdBy")
       VALUES ($1::uuid, $2::date, $3, $4, $5, $6, $7, $8::varchar)
       ON CONFLICT ("userId", "activityDate") WHERE "isDeleted" = false DO UPDATE SET
         "pointsEarned" = user_daily_activities."pointsEarned" + EXCLUDED."pointsEarned",
         "lessonsCompleted" = user_daily_activities."lessonsCompleted" + EXCLUDED."lessonsCompleted",
         "studyMinutes" = user_daily_activities."studyMinutes" + EXCLUDED."studyMinutes",
         "questionsAnswered" = user_daily_activities."questionsAnswered" + EXCLUDED."questionsAnswered",
         "vocabReviewed" = user_daily_activities."vocabReviewed" + EXCLUDED."vocabReviewed"
       RETURNING id, "pointsEarned", "lessonsCompleted", "goalMet"`,
      [
        userId,
        today,
        xp,
        input.lessons || 0,
        input.minutes || 0,
        input.questions || 0,
        input.reviewed || 0,
        userId,
      ],
    );

    const studied = day.lessonsCompleted > 0 || day.pointsEarned >= settings.minXpForStreakDay;
    const streakIncreased = studied && String(stats.lastActivityDate || '') !== today;
    if (streakIncreased) {
      stats.currentStreakDays += 1;
      stats.longestStreakDays = Math.max(stats.longestStreakDays, stats.currentStreakDays);
      stats.lastActivityDate = today;
    }
    stats.totalPoints += xp;
    stats.currentLevel = levelOf(stats.totalPoints);
    await this.ds.getRepository(UserGamificationStatEntity).save(stats);

    const goalMet = day.pointsEarned >= learning.dailyGoalXp;
    await this.ds.query(
      'UPDATE user_daily_activities SET "goalMet" = $2, "streakCount" = $3 WHERE id = $1',
      [day.id, goalMet, stats.currentStreakDays],
    );
    if (xp) {
      await this.ds.query(
        `INSERT INTO point_ledger_entries ("userId", points, reason, "sourceType", "sourceId", "createdBy")
         VALUES ($1::uuid, $2, $3, $4, $5::uuid, $6::varchar)`,
        [userId, xp, input.reason, input.sourceType || null, input.sourceId || null, userId],
      );
      await this.league.addXp(userId, xp);
    }

    let gems = 0;
    if (streakIncreased) {
      const milestone = settings.streakMilestones.find(m => m.days === stats.currentStreakDays);
      if (milestone && milestone.days > profile.lastMilestone) {
        await this.wallet.add(userId, milestone.gems, 'STREAK', `${milestone.days}:${today}`);
        await this.ds.query(
          'UPDATE user_engagements SET "lastMilestone" = $2 WHERE "userId" = $1',
          [userId, milestone.days],
        );
        gems += milestone.gems;
        if (privacy.shareActivity) {
          await this.shareActivity(userId, 'STREAK', { days: milestone.days });
        }
      }
    }
    const completedQuests = await this.quests.progress(userId, { XP: xp, ...input.quests });
    const badges = await this.badges.unlock(userId, stats);
    if (privacy.shareActivity) {
      for (const badge of badges) {
        await this.shareActivity(userId, 'BADGE', { code: badge.code, title: badge.title });
      }
    }
    return {
      stats,
      xp,
      bonusXp,
      gems,
      streakIncreased,
      completedQuests,
      badges,
      dailyGoal: {
        xp: day.pointsEarned,
        target: learning.dailyGoalXp,
        met: goalMet,
        justMet: goalMet && day.pointsEarned - xp < learning.dailyGoalXp,
      },
    };
  }

  async shareActivity(userId: string, type: string, data: Record<string, any>) {
    await this.ds
      .getRepository(FriendActivityEntity)
      .insert({ userId, type, data, createdBy: userId });
  }

  async week(userId: string) {
    const today = await this.platform.today(userId);
    const monday = mondayOf(today);
    const days = await this.activityBetween(userId, monday, addDays(monday, 6));
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i);
      const day = days.get(date);
      return { date, studied: Boolean(day?.studied), frozen: Boolean(day?.frozen) };
    });
  }

  private async activityBetween(userId: string, from: string, to: string) {
    const { minXpForStreakDay } = await this.platform.settings();
    const rows = await this.ds.query(
      `SELECT "activityDate"::text AS date, "pointsEarned" AS xp, "isFrozen" AS frozen,
         ("lessonsCompleted" > 0 OR "pointsEarned" >= $4) AS studied
       FROM user_daily_activities
       WHERE "userId" = $1 AND "isDeleted" = false AND "activityDate" BETWEEN $2 AND $3`,
      [userId, from, to, minXpForStreakDay],
    );
    return new Map<string, any>(rows.map((row: any) => [row.date, row]));
  }

  async streak(userId: string, month?: string) {
    const stats = await this.syncStreak(userId);
    const profile = await this.wallet.ensure(userId);
    const settings = await this.platform.settings();
    const today = await this.platform.today(userId);
    const key = /^\d{4}-(0[1-9]|1[0-2])$/.test(month || '') ? month : today.slice(0, 7);
    const first = `${key}-01`;
    const last = addDays(`${addDays(first, 32).slice(0, 7)}-01`, -1);
    const days = await this.activityBetween(userId, first, last);
    const next = settings.streakMilestones.find(m => m.days > stats.currentStreakDays);
    return {
      current: stats.currentStreakDays,
      longest: stats.longestStreakDays,
      freezes: stats.freezeCredits,
      maxFreezes: settings.maxStreakFreezes,
      days: [...days.values()]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(({ date, studied, frozen, xp }) => ({ date, studied, frozen, xp })),
      nextMilestone: next || null,
      freezePrice: settings.shop.streakFreeze,
      lost: profile.streakLost ? { previous: profile.streakLost.previous } : undefined,
    };
  }

  async clearStreakLost(userId: string) {
    await this.ds.query('UPDATE user_engagements SET "streakLost" = NULL WHERE "userId" = $1', [
      userId,
    ]);
  }

  /** Phần động lực của màn Học. */
  async home(user: UserDto) {
    const stats = await this.syncStreak(user.id);
    const profile = await this.wallet.ensure(user.id);
    const today = await this.platform.today(user.id);
    const { learning } = await this.platform.userSettings(user.id);
    const [day] = await this.ds.query(
      `SELECT "pointsEarned" AS xp FROM user_daily_activities
       WHERE "userId" = $1 AND "activityDate" = $2 AND "isDeleted" = false`,
      [user.id, today],
    );
    const xp = day?.xp || 0;
    return {
      streak: {
        current: stats.currentStreakDays,
        longest: stats.longestStreakDays,
        studiedToday: String(stats.lastActivityDate || '') === today,
        freezes: stats.freezeCredits,
      },
      gems: profile.gems,
      dailyGoal: { xp, target: learning.dailyGoalXp, met: xp >= learning.dailyGoalXp },
      quests: await this.quests.daily(user.id),
      league: await this.league.summary(user),
      notices: {
        leagueResult: Boolean(await this.league.unseenResult(user.id)),
        streakLost: profile.streakLost ? { previous: profile.streakLost.previous } : null,
      },
    };
  }
}

/** Cấp độ tăng chậm dần: cấp n cần 50 × (n − 1)² XP. */
export function levelOf(points: number): number {
  return Math.floor(Math.sqrt(Math.max(0, points) / 50)) + 1;
}
