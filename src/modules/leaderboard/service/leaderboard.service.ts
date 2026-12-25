import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { enumData } from '~/common/enums/base.enum';
import { transformKeys } from '~/common/helpers';
import { UserDto } from '~/dto';
import { LeaderboardSnapshotRepo, UserGamificationStatRepo } from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { PeopleService } from '../../engagement/service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { DEFAULT_TIMEZONE, localDate, mondayOf } from '../../platform/helpers';

@Injectable()
export class LeaderboardService {
  constructor(
    private readonly leaderboardSnapshotRepo: LeaderboardSnapshotRepo,
    private readonly userGamificationStatRepo: UserGamificationStatRepo,
    private readonly i18n: I18nCustomService,
    private readonly actionLogService: ActionLogService,
    private readonly people: PeopleService,
  ) {}

  private periodKey(period: string) {
    if (period === enumData.LEADERBOARD_PERIOD.ALL_TIME.code) return 'ALL';
    return new Date().toISOString().slice(0, 10);
  }

  /** Tính trực tiếp để thứ hạng luôn mới; bảng đã chốt chỉ dành cho quản trị. */
  async getSnapshots(
    boardType: string = enumData.LEADERBOARD_BOARD_TYPE.STUDY_POINTS.code,
    period: string = enumData.LEADERBOARD_PERIOD.ALL_TIME.code,
    examCode?: string,
    viewerId?: string,
  ) {
    const from = this.periodStart(period);
    const rows = await this.scores(boardType, from, examCode);
    const people = await this.people.map(rows.map(row => row.userId));
    return {
      data: rows
        .filter(row => people.has(row.userId))
        .map((row, index) => ({
          id: row.userId,
          boardType,
          period,
          periodKey: from || 'ALL',
          userId: row.userId,
          person: people.get(row.userId),
          rank: index + 1,
          score: Number(row.score),
          metadataJson: { currentStreakDays: Number(row.streak || 0) },
          isMe: Boolean(viewerId) && row.userId === viewerId,
        })),
    };
  }

  /** Ngày bắt đầu kỳ theo giờ Việt Nam, null là toàn thời gian. Tuần bắt đầu từ thứ Hai. */
  private periodStart(period: string): string | null {
    const today = localDate();
    const { DAILY, WEEKLY, MONTHLY } = enumData.LEADERBOARD_PERIOD;
    if (period === DAILY.code) return today;
    if (period === WEEKLY.code) return mondayOf(today);
    if (period === MONTHLY.code) return `${today.slice(0, 7)}-01`;
    return null;
  }

  private async scores(
    boardType: string,
    from: string | null,
    examCode?: string,
  ): Promise<{ userId: string; score: number; streak?: number }[]> {
    const { STUDY_POINTS, STREAK, ARENA_ELO } = enumData.LEADERBOARD_BOARD_TYPE;
    // Mặc định là hiện công khai, nên chỉ loại người đã tắt.
    const visible = `FROM users u
      LEFT JOIN user_settings c ON c."userId" = u.id
      LEFT JOIN user_gamification_stats g ON g."userId" = u.id AND g."isDeleted" = false`;
    const where = `u."isDeleted" = false AND u.email <> 'bot@lingoarena.com'
      AND COALESCE(c.data->'privacy'->>'publicLeaderboard', 'true') <> 'false'`;
    const { manager } = this.userGamificationStatRepo;
    const streak = `COALESCE(max(g."currentStreakDays"), 0)::int AS streak`;

    if (boardType === ARENA_ELO.code) {
      // Theo tuần, tháng: Elo hiện tại của người có trận xếp hạng kết thúc trong kỳ.
      return manager.query(
        `SELECT u.id AS "userId", max(r."eloRating")::int AS score, ${streak} ${visible}
         JOIN arena_ratings r ON r."userId" = u.id AND r."isDeleted" = false AND r."matchesPlayed" > 0
         JOIN exam_structures x ON x.id = r."examStructureId"
         JOIN exam_types e ON e.id = x."examTypeId"
         WHERE ${where} AND ($2::text IS NULL OR upper(e.code) = upper($2))
           AND ($1::date IS NULL OR EXISTS (
             SELECT 1 FROM arena_match_participants p JOIN arena_matches m ON m.id = p."arenaMatchId"
             WHERE p."userId" = u.id AND m."examStructureId" = r."examStructureId" AND m."matchMode" = 'RANKED'
               AND m.status = 'FINISHED' AND (m."finishedAt" AT TIME ZONE '${DEFAULT_TIMEZONE}')::date >= $1::date))
         GROUP BY u.id ORDER BY score DESC, u.id LIMIT 100`,
        [from, examCode || null],
      );
    }
    if (boardType === STREAK.code) {
      return manager.query(
        `SELECT u.id AS "userId", g."currentStreakDays" AS score, g."currentStreakDays" AS streak ${visible}
         WHERE ${where} AND g."currentStreakDays" > 0 ORDER BY score DESC, u.id LIMIT 100`,
      );
    }
    if (boardType !== STUDY_POINTS.code) return [];
    if (!from) {
      return manager.query(
        `SELECT u.id AS "userId", g."totalPoints" AS score, g."currentStreakDays" AS streak ${visible}
         WHERE ${where} AND g."totalPoints" > 0 ORDER BY score DESC, u.id LIMIT 100`,
      );
    }
    return manager.query(
      `SELECT u.id AS "userId", sum(a."pointsEarned")::int AS score, ${streak} ${visible}
       JOIN user_daily_activities a ON a."userId" = u.id AND a."isDeleted" = false AND a."activityDate" >= $1::date
       WHERE ${where} GROUP BY u.id HAVING sum(a."pointsEarned") > 0 ORDER BY score DESC, u.id LIMIT 100`,
      [from],
    );
  }

  @DefTransaction()
  async rebuildSnapshots(user: UserDto) {
    const boardType = enumData.LEADERBOARD_BOARD_TYPE.STUDY_POINTS.code;
    const period = enumData.LEADERBOARD_PERIOD.ALL_TIME.code;
    const periodKey = this.periodKey(period);
    const existing = await this.leaderboardSnapshotRepo.find({
      where: { boardType, period, periodKey },
    });
    if (existing.length) await this.leaderboardSnapshotRepo.remove(existing);
    const stats = await this.userGamificationStatRepo.find({
      order: { totalPoints: 'DESC', createdAt: 'ASC' },
      take: 100,
    });
    const now = new Date();
    const rows = stats.map((item, index) =>
      this.leaderboardSnapshotRepo.create({
        id: uuidv4(),
        boardType,
        period,
        periodKey,
        userId: item.userId,
        rank: index + 1,
        score: item.totalPoints,
        metadataJson: {
          currentStreakDays: item.currentStreakDays,
        },
        snapshottedAt: now,
        createdBy: user.id,
      }),
    );
    if (rows.length) await this.leaderboardSnapshotRepo.save(rows);
    await this.actionLogService.create({
      entityId: user.id,
      entityType: 'LeaderboardSnapshotEntity',
      actionType: enumData.ACTION_LOG.CREATE.code,
      createdBy: user.id,
      actorCode: user.username || user.email || user.id,
      actorName: user.fullName || user.name || user.username || user.email || 'Admin',
      description: 'Rebuild leaderboard snapshots',
      dataBefore: '{}',
      dataAfter: JSON.stringify({ count: rows.length }),
    });
    return { message: this.i18n.commonTranslate('save_success'), data: transformKeys(rows) };
  }
}
