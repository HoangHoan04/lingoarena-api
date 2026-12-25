import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { EmailService } from '../../email/email.service';
import { localDate, localTime } from '../../platform/helpers';
import { JobLockService, PlatformService } from '../../platform/service';

const STEP_MINUTES = 5;
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Nhắc học theo giờ người dùng chọn, chỉ gửi khi hôm đó chưa học và mỗi ngày một lần. */
@Injectable()
export class ReminderService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
    private readonly email: EmailService,
    private readonly lock: JobLockService,
  ) {}

  @Cron(`*/${STEP_MINUTES} * * * *`)
  async remind() {
    await this.lock.run('study-reminder', () => this.send(new Date()));
  }

  async send(now: Date): Promise<number> {
    const rows = await this.ds.query(
      `SELECT us."userId", us.data->'reminder' AS reminder, u.timezone, u.email,
         s."lastActivityDate"::text AS last, s."currentStreakDays" AS streak
       FROM user_settings us JOIN users u ON u.id = us."userId"
       LEFT JOIN user_gamification_stats s ON s."userId" = u.id AND s."isDeleted" = false
       WHERE us.data->'reminder'->>'enabled' = 'true' AND u."isDeleted" = false AND u."suspendedAt" IS NULL`,
    );
    let sent = 0;
    for (const row of rows) {
      const today = localDate(now, row.timezone);
      const late = minutes(localTime(now, row.timezone)) - minutes(row.reminder.time);
      if (late < 0 || late >= STEP_MINUTES * 2 || row.last === today) continue;
      const already = await this.ds.query(
        `SELECT 1 FROM notifications WHERE "userId" = $1 AND type = 'REMINDER' AND "createdAt" > $2`,
        [row.userId, new Date(now.getTime() - 12 * 3600000)],
      );
      if (already.length) continue;
      const body = row.streak
        ? `Học một bài ngắn để giữ chuỗi ${row.streak} ngày của bạn.`
        : 'Dành 5 phút học một bài ngắn hôm nay nhé.';
      await this.platform.notify(row.userId, 'REMINDER', 'Đến giờ học rồi', body, '/learn');
      if (row.reminder.channels?.email) {
        await this.email.sendStudyReminder({ email: row.email, body });
      }
      sent++;
    }
    return sent;
  }
}
