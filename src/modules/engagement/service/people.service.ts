import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';

export type Person = { userId: string; username?: string; name: string; avatarUrl?: string };

/** Tên hiển thị công khai của người dùng. Không bao giờ trả email. */
@Injectable()
export class PeopleService {
  constructor(@Inject(DATA_SOURCE) private readonly ds: DataSource) {}

  async map(userIds: string[]): Promise<Map<string, Person>> {
    const ids = [...new Set(userIds.filter(Boolean))];
    if (!ids.length) return new Map();
    const rows = await this.ds.query(
      `SELECT u.id, u.username, COALESCE(NULLIF(p."displayName", ''), p."fullName") AS name, p."avatarUrl"
       FROM users u LEFT JOIN user_profiles p ON p."userId" = u.id
       WHERE u.id = ANY($1::uuid[]) AND u."isDeleted" = false`,
      [ids],
    );
    return new Map(
      rows.map((row: any) => [
        row.id,
        {
          userId: row.id,
          username: publicUsername(row.username),
          name: row.name || publicUsername(row.username) || 'Người học',
          avatarUrl: row.avatarUrl || undefined,
        },
      ]),
    );
  }

  async one(userId: string): Promise<Person> {
    return (await this.map([userId])).get(userId) || { userId, name: 'Người học' };
  }
}

/** Tài khoản v1 có thể dùng email làm username: không để lộ. */
function publicUsername(username?: string | null): string | undefined {
  return username && !username.includes('@') ? username : undefined;
}
