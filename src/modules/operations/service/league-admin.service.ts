import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { QuestEntity } from '~/entities';
import { LEAGUE_TIERS, LeagueService, PeopleService, tierName } from '../../engagement/service';
import { MAX_TIER } from '../../engagement/service/league.rules';
import { addDays, leagueRulesFor, startOfLocalDay } from '../../platform/helpers';
import { AuditService, PlatformService } from '../../platform/service';

/** XP trong một giờ vượt mức này thì nêu tên để quản trị viên xem lại, không tự phạt. */
const ANOMALY = { xp: 1000, minutes: 60 };
const RESULT = { UP: 'PROMOTED', STAY: 'STAYED', DOWN: 'DEMOTED' };
const PERIODS = ['DAILY', 'MONTHLY', 'FRIEND'];
const METRICS = [
  'ACCURACY_90',
  'REVIEW_CARDS',
  'LISTENING',
  'SPEAKING',
  'LESSONS',
  'XP',
  'DAILY_QUESTS',
];
const AUDIENCES = ['ALL', 'HAS_DUE', 'ZH', 'EN'];

@Injectable()
export class LeagueAdminService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly league: LeagueService,
    private readonly platform: PlatformService,
    private readonly people: PeopleService,
    private readonly audit: AuditService,
  ) {}

  async current() {
    const week = this.league.currentWeek();
    const settings = await this.platform.settings();
    const rules = leagueRulesFor(settings, week);
    const [rows, spikes, [last]] = await Promise.all([
      this.ds.query(
        `SELECT tier, count(*)::int AS groups, sum("memberCount")::int AS members
         FROM league_groups WHERE "weekStart" = $1 GROUP BY 1`,
        [week],
      ),
      this.ds.query(
        `SELECT "userId", max(xp)::int AS xp FROM (
           SELECT "userId", date_trunc('hour', "earnedAt"), sum(points) AS xp FROM point_ledger_entries
           WHERE "earnedAt" >= $1 GROUP BY 1, 2) h
         GROUP BY 1 HAVING max(xp) >= $2 ORDER BY 2 DESC LIMIT 20`,
        [startOfLocalDay(week), ANOMALY.xp],
      ),
      this.ds.query(
        `SELECT "weekStart"::text AS week FROM league_groups WHERE status = 'CLOSED' ORDER BY 1 DESC LIMIT 1`,
      ),
    ]);
    const people = await this.people.map(spikes.map((row: any) => row.userId));
    return {
      weekStart: week,
      weekEnd: addDays(week, 6),
      closesAt: startOfLocalDay(addDays(week, 7)),
      lastClosedWeek: last?.week || null,
      participants: rows.reduce((sum: number, row: any) => sum + row.members, 0),
      groups: rows.reduce((sum: number, row: any) => sum + row.groups, 0),
      tiers: LEAGUE_TIERS.map((name, index) => {
        const tier = index + 1;
        const row = rows.find((item: any) => item.tier === tier);
        return {
          tier,
          name,
          members: row?.members || 0,
          groups: row?.groups || 0,
          promote: tier < MAX_TIER ? rules.promoteCount : 0,
          demote: tier > 1 ? rules.demoteCount : 0,
        };
      }),
      rules,
      nextRules: leagueRulesFor(settings, addDays(week, 7)),
      anomalies: spikes.map((row: any) => ({
        userId: row.userId,
        name: people.get(row.userId)?.name || 'Người học',
        xp: row.xp,
        windowMinutes: ANOMALY.minutes,
      })),
    };
  }

  /** Luật mới áp dụng từ tuần sau, không đổi giữa chừng cuộc đua đang diễn ra. */
  async saveRules(body: Record<string, any>, user: UserDto) {
    const week = this.league.currentWeek();
    const settings = await this.platform.settings();
    const next = { ...leagueRulesFor(settings, addDays(week, 7)) };
    for (const key of Object.keys(next)) {
      if (body[key] === undefined) continue;
      next[key] = Number(body[key]);
      if (!Number.isInteger(next[key]) || next[key] < 0) {
        throw new BusinessException('Luật giải đấu phải là số nguyên không âm');
      }
    }
    if (next.groupSize < 5 || next.groupSize > 100) {
      throw new BusinessException('Mỗi nhóm từ 5 đến 100 người');
    }
    if (next.promoteCount + next.demoteCount >= next.groupSize) {
      throw new BusinessException('Số lên hạng cộng xuống hạng phải nhỏ hơn số người mỗi nhóm');
    }
    await this.platform.updateSettings(
      {
        league: leagueRulesFor(settings, week),
        leagueNext: { from: addDays(week, 7), ...next },
      },
      user.id,
    );
    await this.audit.log(
      user,
      'UPDATE',
      'LeagueRules',
      null,
      'Đổi luật giải đấu từ tuần sau',
      next,
    );
    return this.current();
  }

  async groups({ skip = 0, take = 20, where = {} }: PaginationDto<any>) {
    const params = [where?.weekStart || null, Number(where?.tier) || null];
    const from = `FROM league_groups WHERE ($1::date IS NULL OR "weekStart" = $1) AND ($2::int IS NULL OR tier = $2)`;
    const [[count], rows] = await Promise.all([
      this.ds.query(`SELECT count(*)::int AS n ${from}`, params),
      this.ds.query(
        `SELECT id, "weekStart"::text AS "weekStart", tier, "groupNo", "memberCount", status ${from}
         ORDER BY "weekStart" DESC, tier DESC, "groupNo" OFFSET $3 LIMIT $4`,
        [...params, skip, Math.min(take || 20, 200)],
      ),
    ]);
    return {
      total: count.n,
      data: rows.map((row: any) => ({ ...row, tierName: tierName(row.tier) })),
    };
  }

  async group(id: string) {
    const group = await this.league.standings(id);
    if (!group) throw new NotFoundException('Không tìm thấy nhóm');
    const people = await this.people.map(group.members.map(row => row.userId));
    return {
      id,
      tier: group.tier,
      tierName: tierName(group.tier),
      groupNo: group.groupNo,
      weekStart: group.weekStart,
      weekEnd: addDays(group.weekStart, 6),
      status: group.status,
      members: group.members.map(row => ({
        userId: row.userId,
        name: people.get(row.userId)?.name || 'Người học',
        avatarUrl: people.get(row.userId)?.avatarUrl,
        rank: row.rank,
        weeklyXp: row.weeklyXp,
        result: RESULT[row.result],
        gems: row.gems,
      })),
    };
  }

  async recompute(id: string, user: UserDto) {
    await this.league.recomputeGroup(id);
    await this.audit.log(user, 'UPDATE', 'LeagueGroup', id, 'Tính lại kết quả nhóm giải đấu');
    return this.group(id);
  }

  // ---------- Nhiệm vụ ----------

  private quests() {
    return this.ds.getRepository(QuestEntity);
  }

  async questPage({ skip = 0, take = 20, where = {} }: PaginationDto<any>) {
    const query = this.quests()
      .createQueryBuilder('q')
      .where('q.isDeleted = :deleted', { deleted: where?.isDeleted ?? false });
    for (const key of ['period', 'metric', 'audience']) {
      if (where?.[key]) query.andWhere(`q.${key} = :${key}`, { [key]: where[key] });
    }
    if (where?.keyword) {
      query.andWhere('(q.title ILIKE :kw OR q.code ILIKE :kw)', { kw: `%${where.keyword}%` });
    }
    const [rows, total] = await query
      .orderBy('q.period', 'ASC')
      .addOrderBy('q.code', 'ASC')
      .skip(skip)
      .take(Math.min(take || 20, 200))
      .getManyAndCount();
    const stats = rows.length
      ? await this.ds.query(
          `SELECT "questId", count(*)::int AS assigned, count(*) FILTER (WHERE status IN ('COMPLETED', 'CLAIMED'))::int AS completed
           FROM user_quests WHERE "questId" = ANY($1) AND "createdAt" > now() - interval '30 days' GROUP BY 1`,
          [rows.map(row => row.id)],
        )
      : [];
    return {
      total,
      data: rows.map(row => {
        const used = stats.find((item: any) => item.questId === row.id);
        return { ...row, assigned30d: used?.assigned || 0, completed30d: used?.completed || 0 };
      }),
    };
  }

  async quest(id: string) {
    const row = await this.quests().findOneBy({ id });
    if (!row) throw new NotFoundException('Không tìm thấy nhiệm vụ');
    return row;
  }

  async saveQuest(body: Record<string, any>, user: UserDto, id?: string) {
    const row = id ? await this.quest(id) : this.quests().create({ createdBy: user.id });
    for (const key of [
      'code',
      'title',
      'titleEn',
      'description',
      'period',
      'metric',
      'targetCount',
      'rewardGems',
      'audience',
      'activeFrom',
      'activeTo',
    ]) {
      if (body[key] !== undefined) row[key] = body[key] === '' ? null : body[key];
    }
    row.audience ||= 'ALL';
    row.targetCount = Number(row.targetCount);
    row.rewardGems = Number(row.rewardGems || 0);
    if (!/^[A-Z0-9_]{2,50}$/.test(row.code || '')) {
      throw new BusinessException('Mã gồm chữ in hoa không dấu, số và gạch dưới');
    }
    if (!row.title?.trim()) throw new BusinessException('Cần có tên nhiệm vụ');
    if (!PERIODS.includes(row.period)) throw new BusinessException('Chu kỳ không hợp lệ');
    if (!METRICS.includes(row.metric)) throw new BusinessException('Cách tính không hợp lệ');
    if (!AUDIENCES.includes(row.audience)) throw new BusinessException('Đối tượng không hợp lệ');
    if (!Number.isInteger(row.targetCount) || row.targetCount < 1 || row.targetCount > 100000) {
      throw new BusinessException('Mục tiêu phải là số nguyên dương');
    }
    if (!Number.isInteger(row.rewardGems) || row.rewardGems < 0 || row.rewardGems > 1000) {
      throw new BusinessException('Thưởng từ 0 đến 1000 đá quý');
    }
    for (const key of ['activeFrom', 'activeTo'] as const) {
      if (row[key] && !/^\d{4}-\d{2}-\d{2}$/.test(row[key])) {
        throw new BusinessException('Ngày có dạng YYYY-MM-DD');
      }
    }
    const same = await this.quests().findOneBy({ code: row.code, isDeleted: false });
    if (same && same.id !== row.id) throw new BusinessException('Mã nhiệm vụ đã có');
    row.updatedBy = user.id;
    const saved = await this.quests().save(row);
    await this.audit.log(
      user,
      id ? 'UPDATE' : 'CREATE',
      'Quest',
      saved.id,
      `${id ? 'Sửa' : 'Thêm'} nhiệm vụ "${saved.title}"`,
    );
    return this.quest(saved.id);
  }

  /** Tắt chỉ ngừng giao mới; ai đang làm dở vẫn làm tiếp và nhận thưởng. */
  async setQuestActive(id: string, isActive: boolean, user: UserDto) {
    const row = await this.quest(id);
    if (isActive && (await this.quests().existsBy({ code: row.code, isDeleted: false }))) {
      if (row.isDeleted) throw new BusinessException('Mã nhiệm vụ đang được dùng');
    }
    await this.quests().update(
      { id },
      isActive
        ? { isDeleted: false, deletedAt: null, deletedBy: null }
        : { isDeleted: true, deletedAt: new Date(), deletedBy: user.id },
    );
    await this.audit.log(
      user,
      'UPDATE',
      'Quest',
      id,
      `${isActive ? 'Bật' : 'Tắt'} nhiệm vụ "${row.title}"`,
    );
  }
}
