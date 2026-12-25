import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomInt } from 'crypto';
import { DataSource, MoreThan } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { enumData } from '~/common/enums/base.enum';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { ArenaChallengeEntity, ArenaRoomEntity, ExamStructureEntity } from '~/entities';
import { PeopleService } from '../../engagement/service';
import { PlatformService } from '../../platform/service';
import { ArenaService } from './arena.service';

const ROOM_TTL_MS = 30 * 60_000;
const ROOM_QUESTIONS = 5;
const { PENDING, ACCEPTED, DECLINED, EXPIRED } = enumData.ARENA_CHALLENGE_STATUS;

/** Phòng riêng và lời thách đấu. Cả hai đều mở trận giao hữu, không đổi Elo. */
@Injectable()
export class ArenaSocialService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly arena: ArenaService,
    private readonly people: PeopleService,
    private readonly platform: PlatformService,
  ) {}

  private rooms() {
    return this.ds.getRepository(ArenaRoomEntity);
  }

  private challenges() {
    return this.ds.getRepository(ArenaChallengeEntity);
  }

  // ---------- Phòng riêng ----------

  @DefTransaction()
  async createRoom(examStructureId: string, user: UserDto) {
    if (!examStructureId) throw new BusinessException('Cần chọn kỹ năng để thi đấu');
    const skill = await this.ds
      .getRepository(ExamStructureEntity)
      .findOneBy({ id: examStructureId, isDeleted: false });
    if (!skill) throw new NotFoundException('Không tìm thấy kỹ năng');
    // Mã chỉ cần khác các phòng đang mở, nên dọn phòng hết hạn và phòng cũ của chủ phòng trước.
    await this.ds.query(
      `UPDATE arena_rooms SET "isDeleted" = true, "deletedAt" = now()
       WHERE "isDeleted" = false AND ("expiresAt" < now() OR ("hostUserId" = $1 AND "matchId" IS NULL))`,
      [user.id],
    );
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      const [created] = await this.ds.query(
        `INSERT INTO arena_rooms (code, "examStructureId", "hostUserId", "expiresAt", "createdBy")
         VALUES ($1, $2, $3::uuid, $4, $3::text)
         ON CONFLICT (code) WHERE "isDeleted" = false DO NOTHING RETURNING id`,
        [code, examStructureId, user.id, new Date(Date.now() + ROOM_TTL_MS)],
      );
      if (created) return this.room(created.id, user);
    }
    throw new BusinessException('Chưa tạo được phòng, vui lòng thử lại');
  }

  async joinRoom(code: string, user: UserDto) {
    const room = await this.rooms().findOneBy({
      code: String(code || '').trim(),
      expiresAt: MoreThan(new Date()),
      isDeleted: false,
    });
    if (!room) throw new NotFoundException('Mã phòng không đúng hoặc phòng đã đóng');
    if (![room.hostUserId, room.guestUserId].includes(user.id)) {
      // Điều kiện nằm trong câu lệnh để hai người vào cùng lúc chỉ có một người được nhận.
      const taken = await this.ds.query(
        `UPDATE arena_rooms SET "guestUserId" = $2 WHERE id = $1 AND "guestUserId" IS NULL
           AND "matchId" IS NULL AND "isDeleted" = false RETURNING id`,
        [room.id, user.id],
      );
      if (!taken[0].length) throw new BusinessException('Phòng đã đủ người');
    }
    return this.room(room.id, user);
  }

  async room(id: string, user: UserDto) {
    const row = await this.memberRoom(id, user);
    const people = await this.people.map([row.hostUserId, row.guestUserId]);
    return {
      id: row.id,
      code: row.code,
      status: row.matchId ? 'STARTED' : row.guestUserId ? 'READY' : 'WAITING',
      examStructureId: row.examStructureId,
      host: people.get(row.hostUserId) || null,
      guest: people.get(row.guestUserId) || undefined,
      isHost: row.hostUserId === user.id,
      matchId: row.matchId || undefined,
      expiresAt: row.expiresAt,
    };
  }

  private async memberRoom(id: string, user: UserDto) {
    const row = await this.rooms().findOneBy({ id, isDeleted: false });
    const isMember = row && [row.hostUserId, row.guestUserId].includes(user.id);
    if (!isMember || (!row.matchId && row.expiresAt < new Date())) {
      throw new NotFoundException('Phòng đã đóng');
    }
    return row;
  }

  @DefTransaction()
  async startRoom(id: string, user: UserDto) {
    const member = await this.memberRoom(id, user);
    if (member.hostUserId !== user.id) {
      throw new BusinessException('Chỉ chủ phòng bắt đầu được trận');
    }
    // Khóa dòng để bấm hai lần chỉ mở một trận.
    const row = await this.rooms().findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!row.matchId) {
      if (!row.guestUserId) throw new BusinessException('Phòng chưa có đối thủ');
      const match = await this.arena.createMatch(
        row.examStructureId,
        enumData.ARENA_MATCH_MODE.FRIENDLY.code,
        [{ userId: row.hostUserId }, { userId: row.guestUserId }],
        ROOM_QUESTIONS,
      );
      await this.rooms().update({ id }, { matchId: match.id });
    }
    return this.room(id, user);
  }

  /** Chủ phòng đóng phòng; khách thì chỉ rời đi. */
  async closeRoom(id: string, user: UserDto) {
    const row = await this.memberRoom(id, user);
    if (row.hostUserId === user.id) {
      await this.rooms().update({ id }, { isDeleted: true, deletedAt: new Date() });
    } else if (!row.matchId) {
      await this.rooms().update({ id, guestUserId: user.id }, { guestUserId: null });
    }
    return { id };
  }

  // ---------- Lời thách đấu ----------

  async incoming(user: UserDto) {
    const rows = await this.challenges().find({
      where: {
        opponentUserId: user.id,
        status: PENDING.code,
        expiresAt: MoreThan(new Date()),
        isDeleted: false,
      },
      order: { createdAt: 'DESC' },
      take: 50,
    });
    const people = await this.people.map(rows.map(row => row.challengerUserId));
    return rows.map(row => ({
      id: row.id,
      person: people.get(row.challengerUserId) || null,
      message: row.message || null,
      examStructureId: row.examStructureId,
      expiresAt: row.expiresAt,
    }));
  }

  async challenge(id: string, user: UserDto) {
    const row = await this.challenges().findOneBy({ id, isDeleted: false });
    if (!row || ![row.challengerUserId, row.opponentUserId].includes(user.id)) {
      throw new NotFoundException('Không tìm thấy lời thách đấu');
    }
    const isLate = row.status === PENDING.code && row.expiresAt < new Date();
    return {
      id: row.id,
      status: isLate ? EXPIRED.code : row.status,
      matchId: row.arenaMatchId || undefined,
      expiresAt: row.expiresAt,
    };
  }

  @DefTransaction()
  async respond(id: string, accept: boolean, user: UserDto) {
    const row = await this.challenges().findOne({
      where: { id, opponentUserId: user.id, isDeleted: false },
      lock: { mode: 'pessimistic_write' },
    });
    if (!row) throw new NotFoundException('Không tìm thấy lời thách đấu');
    if (row.status !== PENDING.code) return { matchId: row.arenaMatchId || undefined };
    if (row.expiresAt < new Date()) throw new BusinessException('Lời thách đấu đã hết hạn');
    const match =
      accept &&
      (await this.arena.createMatch(
        row.examStructureId,
        enumData.ARENA_MATCH_MODE.FRIENDLY.code,
        [{ userId: row.challengerUserId }, { userId: row.opponentUserId }],
        ROOM_QUESTIONS,
      ));
    await this.challenges().update(
      { id },
      {
        status: accept ? ACCEPTED.code : DECLINED.code,
        arenaMatchId: match ? match.id : null,
        updatedBy: user.id,
      },
    );
    const { name } = await this.people.one(user.id);
    await this.platform.notify(
      row.challengerUserId,
      'arena_challenge',
      accept ? 'Lời thách đấu được chấp nhận' : 'Lời thách đấu bị từ chối',
      accept ? `${name} đã vào trận, trận đấu bắt đầu ngay` : `${name} chưa thể đấu lúc này`,
      '/arena',
    );
    return { matchId: match ? match.id : undefined };
  }
}
