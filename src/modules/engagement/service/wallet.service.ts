import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { randomInt } from 'crypto';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { ApiException } from '~/common/systems/exceptions';
import { UserEngagementEntity } from '~/entities';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Ví đá quý. Mọi thay đổi số dư đi qua đây và đều có dòng sổ cái. */
@Injectable()
export class WalletService {
  constructor(@Inject(DATA_SOURCE) private readonly ds: DataSource) {}

  async ensure(userId: string): Promise<UserEngagementEntity> {
    const repo = this.ds.getRepository(UserEngagementEntity);
    const found = await repo.findOneBy({ userId });
    if (found) return found;
    for (let i = 0; i < 5; i++) {
      const code = Array.from(
        { length: 8 },
        () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
      ).join('');
      await this.ds.query(
        `INSERT INTO user_engagements ("userId", "friendCode", "createdBy")
         VALUES ($1::uuid, $2::varchar, $3::varchar) ON CONFLICT DO NOTHING`,
        [userId, code, userId],
      );
      const created = await repo.findOneBy({ userId });
      if (created) return created;
    }
    throw new Error('Không tạo được hồ sơ động lực');
  }

  /**
   * Cộng (hoặc trừ khi `amount` âm) đá quý. Có `refId` thì cùng lý do chỉ được tính một lần;
   * lần sau trả `applied: false`.
   */
  @DefTransaction()
  async add(userId: string, amount: number, reason: string, refId?: string) {
    await this.ensure(userId);
    const [row] = await this.ds.query(
      'SELECT gems FROM user_engagements WHERE "userId" = $1 FOR UPDATE',
      [userId],
    );
    const balance = Number(row.gems);
    if (!amount) return { balance, applied: false };
    if (refId) {
      const done = await this.ds.query(
        'SELECT 1 FROM wallet_transactions WHERE "userId" = $1 AND reason = $2 AND "refId" = $3',
        [userId, reason, refId],
      );
      if (done.length) return { balance, applied: false };
    }
    const next = balance + amount;
    if (next < 0) {
      throw new ApiException('Bạn chưa đủ đá quý', HttpStatus.BAD_REQUEST, {
        code: 'NOT_ENOUGH_GEMS',
        missingGems: -next,
      });
    }
    await this.ds.query('UPDATE user_engagements SET gems = $2 WHERE "userId" = $1', [
      userId,
      next,
    ]);
    await this.ds.query(
      `INSERT INTO wallet_transactions ("userId", amount, "balanceAfter", reason, "refId", "createdBy")
       VALUES ($1::uuid, $2, $3, $4, $5, $6::varchar)`,
      [userId, amount, next, reason, refId || null, userId],
    );
    return { balance: next, applied: true };
  }
}
