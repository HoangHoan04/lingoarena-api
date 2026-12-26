import { Inject, Injectable } from '@nestjs/common';
import { DataSource, MoreThanOrEqual } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { GameResultEntity } from '~/entities';
import { PlatformService } from '../../platform/service';
import { startOfLocalDay } from '../../platform/helpers';
import { GameResultDto } from '../dto';
import { gameXp } from '../helpers/game-xp';
import { EngagementService } from './engagement.service';

/** Kỷ lục và XP của trò chơi từ vựng. */
@Injectable()
export class GameService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
    private readonly engagement: EngagementService,
  ) {}

  private repo() {
    return this.ds.getRepository(GameResultEntity);
  }

  async best(userId: string): Promise<{ gameId: string; best: number; plays: number }[]> {
    return this.ds.query(
      `SELECT "gameId", max(score)::int AS best, count(*)::int AS plays
       FROM game_results WHERE "userId" = $1 AND "isDeleted" = false GROUP BY 1`,
      [userId],
    );
  }

  @DefTransaction()
  async finish(userId: string, gameId: string, dto: GameResultDto) {
    // Khóa thống kê của người học trước, để hai ván gửi cùng lúc không vượt giới hạn XP ngày.
    await this.engagement.syncStreak(userId);
    const before = (await this.best(userId)).find(row => row.gameId === gameId)?.best ?? null;
    const same = await this.repo().findOneBy({ userId, clientId: dto.clientId });
    if (same) return { xp: same.xp, best: before, isRecord: false };

    const timezone = await this.platform.timezone(userId);
    const today = await this.platform.today(userId);
    const earned = await this.repo().sum('xp', {
      userId,
      createdAt: MoreThanOrEqual(startOfLocalDay(today, timezone)),
    });
    const correct = Math.min(dto.correct, dto.total);
    const xp = gameXp(correct, dto.durationSeconds, earned || 0);
    const row = await this.repo().save(
      this.repo().create({ ...dto, correct, userId, gameId, xp, createdBy: userId }),
    );
    const result = await this.engagement.study(userId, {
      xp,
      reason: 'GAME',
      sourceType: 'game_result',
      sourceId: row.id,
      minutes: Math.min(30, Math.round(dto.durationSeconds / 60)),
    });
    return {
      xp: result.xp,
      best: Math.max(before ?? 0, dto.score),
      isRecord: dto.score > (before ?? 0),
      dailyGoal: result.dailyGoal,
    };
  }
}
