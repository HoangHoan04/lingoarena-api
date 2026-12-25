import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { UserDto } from '~/dto';
import { FriendActivityEntity, LeagueGroupEntity, LeagueMemberEntity } from '~/entities';
import { addDays, localDate, mondayOf, startOfLocalDay } from '../../platform/helpers';
import { JobLockService, PlatformService } from '../../platform/service';
import { rankGroup } from './league.rules';
import { PeopleService } from './people.service';
import { WalletService } from './wallet.service';

export const LEAGUE_TIERS = [
  'Đồng',
  'Bạc',
  'Vàng',
  'Ngọc bích',
  'Hồng ngọc',
  'Lam ngọc',
  'Tím',
  'Trân châu',
  'Hắc ngọc',
  'Kim cương',
];
export const tierName = (tier: number) => LEAGUE_TIERS[tier - 1];

/** Giải đấu tuần. Tuần tính theo giờ Việt Nam cho mọi người để cả bảng kết thúc cùng lúc. */
@Injectable()
export class LeagueService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
    private readonly wallet: WalletService,
    private readonly people: PeopleService,
    private readonly lock: JobLockService,
  ) {}

  currentWeek(): string {
    return mondayOf(localDate());
  }

  /** Cộng XP tuần; lần đầu trong tuần thì xếp vào một bảng cùng hạng. */
  @DefTransaction()
  async addXp(userId: string, xp: number) {
    if (xp <= 0 || !(await this.platform.isOn('league', { id: userId }))) return;
    const { privacy } = await this.platform.userSettings(userId);
    if (!privacy.showInLeague) return;
    const week = this.currentWeek();
    const updated = await this.incrementXp(userId, week, xp);
    if (updated) return;

    await this.settlePrevious(userId, week);
    const { leagueTier: tier } = await this.wallet.ensure(userId);
    // Khóa theo (tuần, hạng) để hai người vào cùng lúc không làm bảng vượt quá sức chứa.
    await this.ds.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`league:${week}:${tier}`]);
    if (await this.incrementXp(userId, week, xp)) return;
    const { league } = await this.platform.settings();
    const groups = this.ds.getRepository(LeagueGroupEntity);
    const last = await groups.findOne({
      where: { weekStart: week, tier },
      order: { groupNo: 'DESC' },
    });
    const group =
      last && last.memberCount < league.groupSize
        ? last
        : await groups.save(
            groups.create({
              weekStart: week,
              tier,
              groupNo: (last?.groupNo || 0) + 1,
              memberCount: 0,
            }),
          );
    await groups.increment({ id: group.id }, 'memberCount', 1);
    await this.ds.getRepository(LeagueMemberEntity).insert({
      groupId: group.id,
      userId,
      weekStart: week,
      tier,
      weeklyXp: xp,
      createdBy: userId,
    });
  }

  private async incrementXp(userId: string, week: string, xp: number): Promise<boolean> {
    const [, count] = await this.ds.query(
      `UPDATE league_members SET "weeklyXp" = "weeklyXp" + $3, "reachedAt" = now()
       WHERE "userId" = $1 AND "weekStart" = $2`,
      [userId, week, xp],
    );
    return count > 0;
  }

  /** Bảng tuần trước chưa chốt (tác vụ thứ Hai chưa chạy) thì chốt trước khi xếp tuần mới. */
  private async settlePrevious(userId: string, week: string) {
    const rows = await this.ds.query(
      `SELECT g.id FROM league_members m JOIN league_groups g ON g.id = m."groupId"
       WHERE m."userId" = $1 AND g."weekStart" < $2 AND g.status = 'OPEN'`,
      [userId, week],
    );
    for (const row of rows) await this.closeGroup(row.id);
  }

  @Cron('*/10 * * * *')
  async closeFinishedWeeks() {
    await this.lock.run('league-close', async () => {
      const rows = await this.ds.query(
        `SELECT id FROM league_groups WHERE status = 'OPEN' AND "weekStart" < $1 LIMIT 500`,
        [this.currentWeek()],
      );
      for (const row of rows) await this.closeGroup(row.id);
    });
  }

  @DefTransaction()
  async closeGroup(groupId: string) {
    const [group] = await this.ds.query(
      `SELECT tier, status, "weekStart"::text AS "weekStart" FROM league_groups WHERE id = $1 FOR UPDATE`,
      [groupId],
    );
    if (!group || group.status !== 'OPEN') return;
    const members = await this.members(groupId);
    const settings = await this.platform.settings();
    const ranked = rankGroup(members, group.tier, settings);
    for (const item of ranked) {
      await this.ds.getRepository(LeagueMemberEntity).update(item.id, {
        rank: item.rank,
        result: item.result,
        toTier: item.toTier,
        gems: item.gems,
      });
      await this.ds.query('UPDATE user_engagements SET "leagueTier" = $2 WHERE "userId" = $1', [
        item.userId,
        item.toTier,
      ]);
      if (item.gems) await this.wallet.add(item.userId, item.gems, 'LEAGUE', group.weekStart);
      if (item.result === 'UP') {
        await this.ds.getRepository(FriendActivityEntity).insert({
          userId: item.userId,
          type: 'LEAGUE_UP',
          data: { tier: item.toTier, tierName: tierName(item.toTier) } as any,
          createdBy: item.userId,
        });
      }
    }
    await this.ds.getRepository(LeagueGroupEntity).update(groupId, { status: 'CLOSED' });
  }

  private members(groupId: string): Promise<LeagueMemberEntity[]> {
    return this.ds
      .getRepository(LeagueMemberEntity)
      .find({ where: { groupId }, order: { weeklyXp: 'DESC', reachedAt: 'ASC' } });
  }

  async current(user: UserDto) {
    const enabled = await this.platform.isOn('league', user);
    const week = this.currentWeek();
    const settings = await this.platform.settings();
    await this.settlePrevious(user.id, week);
    const { leagueTier: tier } = await this.wallet.ensure(user.id);
    const member = await this.ds
      .getRepository(LeagueMemberEntity)
      .findOneBy({ userId: user.id, weekStart: week });
    const rows = member ? await this.members(member.groupId) : [];
    const people = await this.people.map(rows.map(row => row.userId));
    const ranked = rankGroup(rows, member?.tier || tier, settings);
    const members = ranked.map(row => ({
      ...people.get(row.userId),
      userId: row.userId,
      name: people.get(row.userId)?.name || 'Người học',
      rank: row.rank,
      xp: row.weeklyXp,
      isMe: row.userId === user.id,
      zone: row.result,
    }));
    const me = members.find(row => row.isMe);
    const [last] = await this.ds.query(
      `SELECT rank, tier, result FROM league_members
       WHERE "userId" = $1 AND "weekStart" = $2 AND rank IS NOT NULL`,
      [user.id, addDays(week, -7)],
    );
    const shownTier = member?.tier || tier;
    return {
      enabled,
      joined: Boolean(member),
      tier: shownTier,
      tierName: tierName(shownTier),
      nextTierName: tierName(shownTier + 1),
      weekStart: week,
      endsAt: startOfLocalDay(addDays(week, 7)),
      promoteCount: shownTier < LEAGUE_TIERS.length ? settings.league.promoteCount : 0,
      demoteCount: shownTier > 1 ? settings.league.demoteCount : 0,
      rewards: settings.leagueRewards,
      me: me ? { rank: me.rank, xp: me.xp } : undefined,
      members,
      lastWeek: last ? { rank: last.rank, tier: last.tier, result: last.result } : undefined,
    };
  }

  async summary(user: UserDto) {
    if (!(await this.platform.isOn('league', user))) return null;
    const data = await this.current(user);
    return {
      joined: data.joined,
      tier: data.tier,
      tierName: data.tierName,
      rank: data.me?.rank,
      size: data.joined ? data.members.length : undefined,
      xp: data.me?.xp || 0,
    };
  }

  async unseenResult(userId: string) {
    await this.settlePrevious(userId, this.currentWeek());
    const [row] = await this.ds.query(
      `SELECT m.*, m."weekStart"::text AS week, g."memberCount" FROM league_members m
       JOIN league_groups g ON g.id = m."groupId"
       WHERE m."userId" = $1 AND m.rank IS NOT NULL AND m."seenAt" IS NULL
       ORDER BY m."weekStart" DESC LIMIT 1`,
      [userId],
    );
    if (!row) return null;
    return {
      weekStart: row.week,
      result: row.result,
      rank: row.rank,
      size: row.memberCount,
      xp: row.weeklyXp,
      fromTier: row.tier,
      toTier: row.toTier,
      toTierName: tierName(row.toTier),
      gems: row.gems,
    };
  }

  async markSeen(userId: string) {
    await this.ds.query(
      `UPDATE league_members SET "seenAt" = now()
       WHERE "userId" = $1 AND rank IS NOT NULL AND "seenAt" IS NULL`,
      [userId],
    );
  }
}
