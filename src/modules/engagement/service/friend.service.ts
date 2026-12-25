import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { isUuid } from '~/common/helpers/validate.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { FriendActivityEntity, FriendshipEntity } from '~/entities';
import { localDate, mondayOf } from '../../platform/helpers';
import { PlatformService } from '../../platform/service';
import { tierName } from './league.service';
import { PeopleService } from './people.service';
import { WalletService } from './wallet.service';

@Injectable()
export class FriendService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
    private readonly wallet: WalletService,
    private readonly people: PeopleService,
  ) {}

  private repo() {
    return this.ds.getRepository(FriendshipEntity);
  }

  async friendIds(userId: string): Promise<string[]> {
    const rows = await this.repo().find({
      where: [
        { requesterId: userId, status: 'ACCEPTED', isDeleted: false },
        { addresseeId: userId, status: 'ACCEPTED', isDeleted: false },
      ],
    });
    return rows.map(row => (row.requesterId === userId ? row.addresseeId : row.requesterId));
  }

  private async progress(userIds: string[]): Promise<Map<string, any>> {
    const rows = await this.ds.query(
      `SELECT u.id,
         COALESCE((SELECT SUM(d."pointsEarned") FROM user_daily_activities d
           WHERE d."userId" = u.id AND d."isDeleted" = false AND d."activityDate" >= $2), 0)::int AS "weeklyXp",
         CASE WHEN s."lastActivityDate" >= $3::date - 1 THEN s."currentStreakDays" ELSE 0 END AS streak,
         (SELECT COUNT(DISTINCT c."itemId") FROM memory_cards c JOIN learning_items i ON i.id = c."itemId"
           WHERE c."userId" = u.id AND c.reps > 0 AND i.kind = 'word')::int AS words,
         COALESCE((SELECT SUM(wins) FROM arena_ratings r WHERE r."userId" = u.id), 0)::int AS wins,
         COALESCE(e."leagueTier", 1) AS tier, u."createdAt"
       FROM users u
       LEFT JOIN user_gamification_stats s ON s."userId" = u.id AND s."isDeleted" = false
       LEFT JOIN user_engagements e ON e."userId" = u.id
       WHERE u.id = ANY($1::uuid[])`,
      [userIds, mondayOf(localDate()), localDate()],
    );
    return new Map(rows.map((row: any) => [row.id, row]));
  }

  async list(userId: string) {
    const ids = [userId, ...(await this.friendIds(userId))];
    const [people, progress, profile] = await Promise.all([
      this.people.map(ids),
      this.progress(ids),
      this.wallet.ensure(userId),
    ]);
    const friends = ids
      .filter(id => people.has(id))
      .map(id => ({
        ...people.get(id),
        weeklyXp: progress.get(id)?.weeklyXp || 0,
        streak: progress.get(id)?.streak || 0,
        isMe: id === userId || undefined,
      }))
      .sort((a, b) => b.weeklyXp - a.weeklyXp)
      .map((row, i) => ({ ...row, rank: i + 1 }));
    return { myCode: profile.friendCode, friends };
  }

  async requests(userId: string) {
    const rows = await this.repo().find({
      where: [
        { requesterId: userId, status: 'PENDING', isDeleted: false },
        { addresseeId: userId, status: 'PENDING', isDeleted: false },
      ],
      order: { createdAt: 'DESC' },
    });
    const otherId = (row: FriendshipEntity) =>
      row.requesterId === userId ? row.addresseeId : row.requesterId;
    const people = await this.people.map(rows.map(otherId));
    const learning = rows.length
      ? await this.ds.query(
          `SELECT uc."userId", c.name FROM user_courses uc JOIN learn_courses c ON c.id = uc."courseId"
           WHERE uc."isActive" AND uc."userId" = ANY($1::uuid[])`,
          [rows.map(otherId)],
        )
      : [];
    const view = (row: FriendshipEntity) => ({
      id: row.id,
      person: people.get(otherId(row)),
      learning: learning.find((item: any) => item.userId === otherId(row))?.name,
      createdAt: row.createdAt,
    });
    const visible = rows.filter(row => people.has(otherId(row)));
    return {
      incoming: visible.filter(row => row.addresseeId === userId).map(view),
      outgoing: visible.filter(row => row.requesterId === userId).map(view),
    };
  }

  private async findPerson(input: { code?: string; username?: string }): Promise<string> {
    const code = String(input.code || '')
      .trim()
      .toUpperCase();
    const [row] = code
      ? await this.ds.query(
          `SELECT e."userId" AS id, true AS "byCode" FROM user_engagements e JOIN users u ON u.id = e."userId"
           WHERE e."friendCode" = $1 AND u."isDeleted" = false`,
          [code],
        )
      : await this.ds.query(
          `SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND "isDeleted" = false`,
          [String(input.username || '').trim()],
        );
    // Người tắt "cho phép tìm thấy" chỉ kết bạn được bằng mã; trả cùng một lỗi để không lộ tài khoản.
    if (row && !row.byCode && !(await this.platform.userSettings(row.id)).privacy.discoverable) {
      throw new NotFoundException('Không tìm thấy người này');
    }
    if (!row) throw new NotFoundException('Không tìm thấy người này');
    return row.id;
  }

  @DefTransaction()
  async request(userId: string, input: { code?: string; username?: string }) {
    const target = await this.findPerson(input);
    if (target === userId) throw new BusinessException('Đây là mã của chính bạn');
    const existing = await this.repo().findOne({
      where: [
        { requesterId: userId, addresseeId: target, isDeleted: false },
        { requesterId: target, addresseeId: userId, isDeleted: false },
      ],
    });
    if (existing?.status === 'ACCEPTED') throw new BusinessException('Hai bạn đã là bạn bè');
    if (existing?.requesterId === target) {
      await this.repo().update(existing.id, { status: 'ACCEPTED' });
      return { status: 'ACCEPTED' };
    }
    if (!existing) {
      await this.repo().insert({ requesterId: userId, addresseeId: target, createdBy: userId });
      const { name } = await this.people.one(userId);
      await this.platform.notify(
        target,
        'FRIEND',
        'Lời mời kết bạn',
        `${name} muốn kết bạn với bạn`,
        '/friends',
      );
    }
    return { status: 'PENDING' };
  }

  async respond(userId: string, id: string, accept: boolean) {
    const row = await this.repo().findOneBy({
      id,
      addresseeId: userId,
      status: 'PENDING',
      isDeleted: false,
    });
    if (!row) throw new NotFoundException('Không tìm thấy lời mời');
    if (!accept) {
      await this.repo().delete(id);
      return { status: 'DECLINED' };
    }
    await this.repo().update(id, { status: 'ACCEPTED' });
    const { name } = await this.people.one(userId);
    await this.platform.notify(
      row.requesterId,
      'FRIEND',
      'Đã thành bạn bè',
      `${name} đã nhận lời kết bạn`,
      '/friends',
    );
    return { status: 'ACCEPTED' };
  }

  async remove(userId: string, friendId: string) {
    await this.repo().delete({ requesterId: userId, addresseeId: friendId });
    await this.repo().delete({ requesterId: friendId, addresseeId: userId });
  }

  async activity(userId: string) {
    const ids = await this.friendIds(userId);
    if (!ids.length) return [];
    const rows = await this.ds
      .getRepository(FriendActivityEntity)
      .find({ where: { userId: In(ids) }, order: { createdAt: 'DESC' }, take: 30 });
    const people = await this.people.map(rows.map(row => row.userId));
    return rows
      .filter(row => people.has(row.userId))
      .map(row => ({
        id: row.id,
        person: people.get(row.userId),
        type: row.type,
        data: row.data,
        at: row.createdAt,
        cheered: row.cheeredBy.includes(userId),
      }));
  }

  async cheer(userId: string, id: string) {
    const row = await this.ds.getRepository(FriendActivityEntity).findOneBy({ id });
    if (!row || !(await this.friendIds(userId)).includes(row.userId)) {
      throw new NotFoundException('Không tìm thấy hoạt động');
    }
    const [, count] = await this.ds.query(
      `UPDATE friend_activities SET "cheeredBy" = "cheeredBy" || $2::jsonb
       WHERE id = $1 AND NOT "cheeredBy" ? $3`,
      [id, JSON.stringify([userId]), userId],
    );
    if (count) {
      const { name } = await this.people.one(userId);
      await this.platform.notify(
        row.userId,
        'FRIEND',
        'Lời chúc mừng',
        `${name} chúc mừng bạn`,
        '/friends',
      );
    }
    return { cheered: true };
  }

  async profile(viewerId: string, usernameOrId: string) {
    const [user] = await this.ds.query(
      `SELECT id FROM users WHERE "isDeleted" = false AND ${isUuid(usernameOrId) ? 'id = $1::uuid' : 'LOWER(username) = LOWER($1)'}`,
      [usernameOrId],
    );
    if (!user) throw new NotFoundException('Không tìm thấy người này');
    const targetId = user.id;
    const isFriend = (await this.friendIds(viewerId)).includes(targetId);
    const { privacy } = await this.platform.userSettings(targetId);
    const canSee = targetId === viewerId || isFriend || privacy.discoverable;
    if (!canSee) throw new NotFoundException('Không tìm thấy người này');
    const [person, progress] = await Promise.all([
      this.people.one(targetId),
      this.progress([targetId, viewerId]),
    ]);
    const them = progress.get(targetId);
    const me = progress.get(viewerId);
    const basic = { person, joinedAt: them.createdAt, isFriend };
    if (targetId !== viewerId && !isFriend && !privacy.publicLeaderboard) return basic;
    const courses = await this.ds.query(
      `SELECT c.id, c.name AS title, c."toLang" FROM user_courses uc
       JOIN learn_courses c ON c.id = uc."courseId" WHERE uc."userId" = $1 ORDER BY uc."createdAt"`,
      [targetId],
    );
    return {
      ...basic,
      streak: them.streak,
      weeklyXp: them.weeklyXp,
      tier: privacy.showInLeague ? them.tier : undefined,
      tierName: privacy.showInLeague ? tierName(them.tier) : undefined,
      courses,
      compare: {
        weeklyXp: [them.weeklyXp, me.weeklyXp],
        wordsLearned: [them.words, me.words],
        arenaWins: [them.wins, me.wins],
      },
    };
  }
}
