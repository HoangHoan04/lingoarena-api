import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource, In } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { QuestEntity, UserQuestEntity } from '~/entities';
import { addDays, localDate, mondayOf, startOfLocalDay } from '../../platform/helpers';
import { bucket, PlatformService } from '../../platform/service';
import { PeopleService } from './people.service';
import { WalletService } from './wallet.service';

export type QuestMetric =
  'ACCURACY_90' | 'REVIEW_CARDS' | 'LISTENING' | 'SPEAKING' | 'LESSONS' | 'XP' | 'DAILY_QUESTS';

const DAILY_COUNT = 3;
const HOUR = 3600000;

@Injectable()
export class QuestService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
    private readonly wallet: WalletService,
    private readonly people: PeopleService,
  ) {}

  private repo() {
    return this.ds.getRepository(UserQuestEntity);
  }

  private async activeQuests(period: string, today: string): Promise<QuestEntity[]> {
    const rows = await this.ds
      .getRepository(QuestEntity)
      .find({ where: { period, isDeleted: false }, order: { code: 'ASC' } });
    return rows.filter(
      q => (!q.activeFrom || q.activeFrom <= today) && (!q.activeTo || q.activeTo >= today),
    );
  }

  /** Giao nhiệm vụ ngày và tháng cho người học nếu chưa có. Kết quả ổn định trong ngày. */
  async ensure(userId: string) {
    const timezone = await this.platform.timezone(userId);
    const today = localDate(new Date(), timezone);
    const month = today.slice(0, 7);
    const existing = await this.repo().findBy({ userId, periodKey: In([today, month]) });
    const rows: Partial<UserQuestEntity>[] = [];

    if (!existing.some(row => row.periodKey === today)) {
      const [state] = await this.ds.query(
        `SELECT EXISTS (SELECT 1 FROM memory_cards WHERE "userId" = $1 AND due <= now()) AS due,
           (SELECT c."toLang" FROM user_courses uc JOIN learn_courses c ON c.id = uc."courseId"
            WHERE uc."userId" = $1 AND uc."isActive" LIMIT 1) AS lang`,
        [userId],
      );
      const fits = (q: QuestEntity) =>
        q.audience === 'ALL' ||
        (q.audience === 'HAS_DUE' && state.due) ||
        (q.audience === 'ZH' && state.lang === 'zh-Hans') ||
        (q.audience === 'EN' && state.lang === 'en');
      const pool = (await this.activeQuests('DAILY', today)).filter(fits);
      pool.sort(
        (a, b) => bucket(`${userId}:${today}:${a.code}`) - bucket(`${userId}:${today}:${b.code}`),
      );
      const endsAt = startOfLocalDay(addDays(today, 1), timezone);
      const metrics = new Set<string>();
      for (const quest of pool) {
        if (metrics.size >= DAILY_COUNT) break;
        if (metrics.has(quest.metric)) continue;
        metrics.add(quest.metric);
        rows.push({ userId, questId: quest.id, periodKey: today, endsAt });
      }
    }
    if (!existing.some(row => row.periodKey === month)) {
      const [quest] = await this.activeQuests('MONTHLY', today);
      const next = addDays(`${month}-01`, 32).slice(0, 7);
      if (quest) {
        rows.push({
          userId,
          questId: quest.id,
          periodKey: month,
          endsAt: startOfLocalDay(`${next}-01`, timezone),
        });
      }
    }
    if (rows.length) {
      await this.repo().createQueryBuilder().insert().values(rows).orIgnore().execute();
    }
  }

  /** Ghi tiến độ. Trả các nhiệm vụ vừa hoàn thành ở lần gọi này. */
  @DefTransaction()
  async progress(
    userId: string,
    increments: Partial<Record<QuestMetric, number>>,
  ): Promise<string[]> {
    await this.ensure(userId);
    const completed = await this.applyProgress(userId, increments);
    const daily = completed.filter(item => item.period === 'DAILY').length;
    if (daily) completed.push(...(await this.applyProgress(userId, { DAILY_QUESTS: daily })));
    return completed.map(item => item.id);
  }

  private async applyProgress(userId: string, increments: Partial<Record<QuestMetric, number>>) {
    const done: { id: string; period: string }[] = [];
    for (const [metric, amount] of Object.entries(increments)) {
      if (!amount || amount <= 0) continue;
      const [rows] = await this.ds.query(
        `UPDATE user_quests uq SET progress = uq.progress + $3
         FROM quests q
         WHERE q.id = uq."questId" AND uq."userId" = $1 AND q.metric = $2
           AND uq.status = 'ACTIVE' AND uq."endsAt" > now()
         RETURNING uq.id, uq.progress, uq."pairId", q."targetCount", q.period`,
        [userId, metric, amount],
      );
      for (const row of rows) {
        let total = row.progress;
        if (row.pairId) {
          const [sum] = await this.ds.query(
            'SELECT SUM(progress)::int AS total FROM user_quests WHERE "pairId" = $1',
            [row.pairId],
          );
          total = sum.total;
        }
        if (total < row.targetCount) continue;
        await this.ds.query(
          `UPDATE user_quests SET status = 'COMPLETED'
           WHERE status = 'ACTIVE' AND (id = $1 OR ("pairId" IS NOT NULL AND "pairId" = $2))`,
          [row.id, row.pairId],
        );
        done.push({ id: row.id, period: row.period });
      }
    }
    return done;
  }

  private async view(rows: UserQuestEntity[], justCompleted: string[] = []) {
    if (!rows.length) return [];
    const quests = await this.ds
      .getRepository(QuestEntity)
      .find({ where: { id: In(rows.map(row => row.questId)) } });
    const byId = new Map(quests.map(q => [q.id, q]));
    const pairIds = rows.map(row => row.pairId).filter(Boolean);
    const mates = pairIds.length ? await this.repo().findBy({ pairId: In(pairIds) }) : [];
    const people = await this.people.map(rows.map(row => row.partnerUserId));
    return rows.map(row => {
      const quest = byId.get(row.questId);
      const mate = mates.find(item => item.pairId === row.pairId && item.userId !== row.userId);
      const progress = row.progress + (row.pairId ? mate?.progress || 0 : 0);
      return {
        id: row.id,
        questId: row.questId,
        kind: quest.period === 'FRIEND' ? 'PAIR' : quest.period,
        title: quest.title,
        metric: quest.metric,
        progress: Math.min(progress, quest.targetCount),
        target: quest.targetCount,
        rewardGems: quest.rewardGems,
        status: row.status,
        endsAt: row.endsAt,
        justCompleted: justCompleted.includes(row.id) || undefined,
        partner: row.partnerUserId
          ? {
              ...(people.get(row.partnerUserId) || {
                userId: row.partnerUserId,
                name: 'Người học',
              }),
              progress: mate?.progress || 0,
            }
          : undefined,
      };
    });
  }

  async daily(userId: string, justCompleted: string[] = []) {
    await this.ensure(userId);
    const today = await this.platform.today(userId);
    const rows = await this.repo().find({
      where: { userId, periodKey: today },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
    return this.view(rows, justCompleted);
  }

  private pairKey() {
    return `pair:${mondayOf(localDate())}`;
  }

  async all(userId: string) {
    const daily = await this.daily(userId);
    const today = await this.platform.today(userId);
    const monthly = await this.view(
      await this.repo().findBy({ userId, periodKey: today.slice(0, 7) }),
    );
    const pairs = await this.repo().findBy({ userId, periodKey: this.pairKey() });
    const live = pairs.filter(
      row =>
        row.status !== 'DECLINED' && (row.status !== 'INVITED' || row.inviteExpiresAt > new Date()),
    );
    const received = live.filter(row => row.status === 'INVITED' && row.invitedByUserId !== userId);
    const mine = live.filter(row => !received.includes(row));
    const invites = await this.view(received);
    return {
      daily,
      monthly: monthly[0] || null,
      pair: (await this.view(mine))[0] || null,
      pairInvites: invites.map(quest => {
        const { progress: _progress, ...from } = quest.partner;
        return { ...quest, from };
      }),
    };
  }

  @DefTransaction()
  async claim(userId: string, id: string) {
    const [rows] = await this.ds.query(
      `UPDATE user_quests SET status = 'CLAIMED' WHERE id = $1 AND "userId" = $2 AND status = 'COMPLETED'
       RETURNING "questId"`,
      [id, userId],
    );
    if (!rows.length) throw new BusinessException('Nhiệm vụ chưa hoàn thành hoặc đã nhận thưởng');
    const quest = await this.ds.getRepository(QuestEntity).findOneBy({ id: rows[0].questId });
    const { balance } = await this.wallet.add(userId, quest.rewardGems, 'QUEST', id);
    return { gems: quest.rewardGems, balance };
  }

  private async hasPairThisWeek(userId: string): Promise<boolean> {
    const rows = await this.repo().findBy({ userId, periodKey: this.pairKey() });
    return rows.some(
      row =>
        ['ACTIVE', 'COMPLETED', 'CLAIMED'].includes(row.status) ||
        (row.status === 'INVITED' &&
          row.invitedByUserId === userId &&
          row.inviteExpiresAt > new Date()),
    );
  }

  @DefTransaction()
  async invite(userId: string, friendUserId: string) {
    const friends = await this.ds.query(
      `SELECT 1 FROM friendships WHERE status = 'ACCEPTED' AND "isDeleted" = false
       AND (("requesterId" = $1 AND "addresseeId" = $2) OR ("requesterId" = $2 AND "addresseeId" = $1))`,
      [userId, friendUserId],
    );
    if (!friends.length) throw new BusinessException('Hai bạn chưa kết bạn');
    if (await this.hasPairThisWeek(userId)) {
      throw new BusinessException('Tuần này bạn đã có nhiệm vụ đôi');
    }
    if (await this.hasPairThisWeek(friendUserId)) {
      throw new BusinessException('Bạn ấy đã có nhiệm vụ đôi trong tuần này');
    }
    const [quest] = await this.activeQuests('FRIEND', localDate());
    if (!quest) throw new BusinessException('Tuần này chưa có nhiệm vụ đôi');
    const periodKey = this.pairKey();
    const taken = await this.repo().findBy([
      { userId, questId: quest.id, periodKey },
      { userId: friendUserId, questId: quest.id, periodKey },
    ]);
    // Lời mời cũ đã hết hạn hoặc bị từ chối: nhường chỗ cho lời mời mới trong cùng tuần.
    if (taken.length) await this.repo().delete({ id: In(taken.map(row => row.id)) });
    const pairId = randomUUID();
    const shared = {
      questId: quest.id,
      periodKey,
      pairId,
      status: 'INVITED',
      invitedByUserId: userId,
      inviteExpiresAt: new Date(Date.now() + 24 * HOUR),
      endsAt: startOfLocalDay(addDays(mondayOf(localDate()), 7)),
    };
    await this.repo().insert([
      { ...shared, userId, partnerUserId: friendUserId },
      { ...shared, userId: friendUserId, partnerUserId: userId },
    ]);
    const { name } = await this.people.one(userId);
    await this.platform.notify(
      friendUserId,
      'QUEST',
      'Lời mời làm nhiệm vụ đôi',
      `${name} rủ bạn cùng làm "${quest.title}"`,
      '/quests',
    );
    return this.all(userId);
  }

  @DefTransaction()
  async respond(userId: string, id: string, accept: boolean) {
    const row = await this.repo().findOneBy({ id, userId, status: 'INVITED' });
    if (!row || row.invitedByUserId === userId)
      throw new NotFoundException('Không tìm thấy lời mời');
    if (row.inviteExpiresAt < new Date()) throw new BusinessException('Lời mời đã hết hạn');
    if (accept && (await this.hasPairThisWeek(userId))) {
      throw new BusinessException('Tuần này bạn đã có nhiệm vụ đôi');
    }
    await this.repo().update({ pairId: row.pairId }, { status: accept ? 'ACTIVE' : 'DECLINED' });
    return this.all(userId);
  }
}
