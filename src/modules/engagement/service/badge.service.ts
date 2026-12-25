import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { AchievementEntity, UserAchievementEntity, UserGamificationStatEntity } from '~/entities';
import { levelOf } from '../helpers/level';

type Metrics = Record<string, number>;

/**
 * Huy hiệu tính từ `criteriaJson` `{ type, value }`. Loại: points, streak, lessons, units, words,
 * reviews, exams, arena_wins, league_tier, level. Dữ liệu v1 dùng `pointsRequired`/`points` vẫn hiểu là điểm.
 */
@Injectable()
export class BadgeService {
  constructor(@Inject(DATA_SOURCE) private readonly ds: DataSource) {}

  private criteria(item: AchievementEntity) {
    const raw = (item.criteriaJson || {}) as Record<string, any>;
    return {
      type: String(raw.type || 'points'),
      target: Number(raw.pointsRequired ?? raw.points ?? raw.value ?? 0),
    };
  }

  private async metrics(userId: string, stats?: UserGamificationStatEntity): Promise<Metrics> {
    const [row] = await this.ds.query(
      `SELECT
        (SELECT COUNT(*) FROM user_lesson_progress WHERE "userId" = $1 AND "completedAt" IS NOT NULL)::int AS lessons,
        (SELECT COUNT(*) FROM user_unit_progress WHERE "userId" = $1 AND "completedAt" IS NOT NULL AND NOT "isSkipped")::int AS units,
        (SELECT COUNT(DISTINCT c."itemId") FROM memory_cards c JOIN learning_items i ON i.id = c."itemId"
          WHERE c."userId" = $1 AND c.reps > 0 AND i.kind = 'word')::int AS words,
        (SELECT COUNT(*) FROM review_logs WHERE "userId" = $1 AND source = 'review')::int AS reviews,
        (SELECT COUNT(*) FROM assessment_attempts WHERE "userId" = $1 AND "submittedAt" IS NOT NULL AND "isDeleted" = false)::int AS exams,
        (SELECT COALESCE(SUM(wins), 0) FROM arena_ratings WHERE "userId" = $1)::int AS "arenaWins",
        (SELECT COALESCE(MAX("toTier"), 1) FROM league_members WHERE "userId" = $1)::int AS "leagueTier",
        (SELECT "totalPoints" FROM user_gamification_stats WHERE "userId" = $1 AND "isDeleted" = false) AS points,
        (SELECT "longestStreakDays" FROM user_gamification_stats WHERE "userId" = $1 AND "isDeleted" = false) AS streak`,
      [userId],
    );
    const points = stats?.totalPoints ?? row.points ?? 0;
    return {
      ...row,
      arena_wins: row.arenaWins,
      league_tier: row.leagueTier,
      level: levelOf(points),
      points,
      streak: stats?.longestStreakDays ?? row.streak ?? 0,
    };
  }

  async list(userId: string) {
    const [items, earned, metrics] = await Promise.all([
      this.ds
        .getRepository(AchievementEntity)
        .find({ where: { isDeleted: false }, order: { category: 'ASC', createdAt: 'ASC' } }),
      this.ds.getRepository(UserAchievementEntity).findBy({ userId, isDeleted: false }),
      this.metrics(userId),
    ]);
    const earnedAt = new Map(earned.map(row => [row.achievementId, row.earnedAt]));
    const badges = items.map(item => {
      const { type, target } = this.criteria(item);
      const at = earnedAt.get(item.id);
      return {
        id: item.id,
        code: item.code,
        title: item.title,
        description: item.description,
        category: item.category,
        iconUrl: item.iconUrl,
        icon: item.icon || undefined,
        color: item.color || undefined,
        earnedAt: at,
        progress: at ? target : Math.min(metrics[type] ?? metrics.points, target),
        target,
      };
    });
    return { earned: earned.length, total: items.length, items: badges };
  }

  async unlock(userId: string, stats?: UserGamificationStatEntity) {
    const pending: AchievementEntity[] = await this.ds
      .getRepository(AchievementEntity)
      .createQueryBuilder('a')
      .where('a.isDeleted = false')
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM user_achievements ua WHERE ua."achievementId" = a.id AND ua."userId" = :userId AND ua."isDeleted" = false)',
        { userId },
      )
      .getMany();
    if (!pending.length) return [];
    const metrics = await this.metrics(userId, stats);
    const met = pending.filter(item => {
      const { type, target } = this.criteria(item);
      return target > 0 && (metrics[type] ?? metrics.points) >= target;
    });
    const now = new Date();
    if (met.length) {
      await this.ds
        .getRepository(UserAchievementEntity)
        .createQueryBuilder()
        .insert()
        .values(
          met.map(item => ({ userId, achievementId: item.id, earnedAt: now, createdBy: userId })),
        )
        .orIgnore()
        .execute();
    }
    return met.map(item => ({
      id: item.id,
      code: item.code,
      title: item.title,
      description: item.description,
      category: item.category,
      iconUrl: item.iconUrl,
      icon: item.icon || undefined,
      color: item.color || undefined,
      earnedAt: now,
      progress: this.criteria(item).target,
      target: this.criteria(item).target,
    }));
  }
}
