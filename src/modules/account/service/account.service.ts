import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { UserDto } from '~/dto';
import {
  BadgeService,
  EngagementService,
  FriendService,
  PeopleService,
  WalletService,
} from '../../engagement/service';
import { PathService } from '../../learn/service';
import { levelOf } from '../../engagement/helpers/level';
import { SKILL_BY_TYPE } from '../../exercise/core';
import { MemoryService } from '../../memory/service';
import { addDays } from '../../platform/helpers';
import { PlatformService, QuotaService } from '../../platform/service';

/** Bảng chứa bí mật đăng nhập, không đưa vào tệp xuất dữ liệu. */
const PRIVATE_TABLES = ['user_sessions', 'verification_codes', 'push_subscriptions'];
const SKILLS = ['VOCABULARY', 'GRAMMAR', 'LISTENING', 'SPEAKING', 'READING', 'WRITING'];

/** Bản ghi bài thi nói của người dùng `$1`. */
const ATTEMPT_AUDIO = `FROM attempt_answers a JOIN attempt_questions q ON q.id = a."attemptQuestionId"
  JOIN assessment_attempts t ON t.id = q."attemptId" JOIN assessments s ON s.id = t."assessmentId"
  WHERE t."userId" = $1 AND a."hasAudio"`;

@Injectable()
export class AccountService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
    private readonly quota: QuotaService,
    private readonly people: PeopleService,
    private readonly wallet: WalletService,
    private readonly engagement: EngagementService,
    private readonly badges: BadgeService,
    private readonly friends: FriendService,
    private readonly memory: MemoryService,
    private readonly paths: PathService,
  ) {}

  async stats(user: UserDto) {
    const userId = user.id;
    const today = await this.platform.today(userId);
    const from = addDays(today, -26 * 7 + 1);
    const stats = await this.engagement.syncStreak(userId);
    const [
      person,
      profile,
      plan,
      summary,
      badges,
      friends,
      courses,
      heatmap,
      skills,
      [extra],
      orgs,
    ] = await Promise.all([
      this.people.one(userId),
      this.wallet.ensure(userId),
      this.quota.planCode(userId),
      this.memory.summary(userId),
      this.badges.list(userId),
      this.friends.list(userId),
      this.paths.myCourses(userId),
      this.ds.query(
        `SELECT to_char("activityDate", 'YYYY-MM-DD') AS date, "pointsEarned" AS xp, "studyMinutes" AS minutes
           FROM user_daily_activities
           WHERE "userId" = $1 AND "activityDate" >= $2 AND "isDeleted" = false
             AND ("pointsEarned" > 0 OR "studyMinutes" > 0) ORDER BY 1`,
        [userId, from],
      ),
      this.ds.query(
        `SELECT ${SKILL_BY_TYPE} AS code, count(*)::int AS n,
             round(100.0 * count(*) FILTER (WHERE correct) / count(*))::int AS score
           FROM answer_events WHERE "userId" = $1 AND attempt = 1 AND "isSkipped" = false
             AND "createdAt" > now() - interval '60 days' GROUP BY 1`,
        [userId],
      ),
      this.ds.query(
        `SELECT u."createdAt" AS "joinedAt",
             (SELECT count(DISTINCT i.id) FROM memory_cards c JOIN learning_items i ON i.id = c."itemId"
              WHERE c."userId" = u.id AND i.kind = 'word' AND c.reps > 0)::int AS words,
             (SELECT count(*) FROM assessment_attempts a
              WHERE a."userId" = u.id AND a."submittedAt" IS NOT NULL AND a."isDeleted" = false)::int AS exams
           FROM users u WHERE u.id = $1`,
        [userId],
      ),
      this.ds.query(
        `SELECT o.id, o.name FROM organization_members m JOIN organizations o ON o.id = m."organizationId"
           WHERE m."userId" = $1 AND m."isDeleted" = false AND o."isDeleted" = false`,
        [userId],
      ),
    ]);
    // Dưới 10 câu thì chưa đủ để nói về một kỹ năng.
    const scoreOf = new Map(
      skills.filter((row: any) => row.n >= 10).map((r: any) => [r.code, r.score]),
    );
    const others = friends.friends.filter(item => !item.isMe);
    return {
      person,
      friendCode: profile.friendCode,
      joinedAt: extra.joinedAt,
      plan,
      streak: stats.currentStreakDays,
      longestStreak: stats.longestStreakDays,
      totalXp: stats.totalPoints,
      level: levelOf(stats.totalPoints),
      strongItems: summary.memory.strong,
      wordsLearned: extra.words,
      examsTaken: extra.exams,
      activeDays26w: heatmap.length,
      heatmap,
      courses,
      skills: SKILLS.map(code => ({ code, score: scoreOf.get(code) ?? null })),
      badges: badges.items.filter(item => item.earnedAt),
      friends: others.slice(0, 6),
      friendCount: others.length,
      notebookCount: summary.notebookCount,
      organizations: orgs,
    };
  }

  /** Mọi dòng dữ liệu gắn với người dùng, trừ bí mật đăng nhập và tệp âm thanh. */
  async export(userId: string) {
    const [account] = await this.ds.query(
      `SELECT to_jsonb(u) - 'passwordHash' AS data FROM users u WHERE id = $1`,
      [userId],
    );
    const tables = await this.ds.query(
      `SELECT c.table_name AS name, c.data_type AS type FROM information_schema.columns c
       JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
       WHERE c.table_schema = current_schema() AND c.column_name = 'userId' AND t.table_type = 'BASE TABLE'
         AND NOT c.table_name = ANY($1) ORDER BY 1`,
      [PRIVATE_TABLES],
    );
    const data: Record<string, unknown[]> = {};
    for (const table of tables) {
      const rows = await this.ds.query(
        `SELECT to_jsonb(t) - 'audio' AS row FROM "${table.name}" t WHERE "userId"::text = $1 LIMIT 50000`,
        [userId],
      );
      if (rows.length) data[table.name] = rows.map((item: any) => item.row);
    }
    const nested: Record<string, string> = {
      conversation_messages: `SELECT to_jsonb(m) AS row FROM conversation_messages m WHERE m."senderUserId" = $1`,
      attempt_answers: `SELECT to_jsonb(a) - 'audio' AS row FROM attempt_answers a
        JOIN attempt_questions q ON q.id = a."attemptQuestionId"
        JOIN assessment_attempts t ON t.id = q."attemptId" WHERE t."userId" = $1`,
      custom_words: `SELECT to_jsonb(i) AS row FROM learning_items i WHERE i."ownerUserId" = $1`,
    };
    for (const [name, sql] of Object.entries(nested)) {
      const rows = await this.ds.query(`${sql} LIMIT 50000`, [userId]);
      if (rows.length) data[name] = rows.map((item: any) => item.row);
    }
    return { exportedAt: new Date().toISOString(), account: account?.data, data };
  }

  recordings(userId: string) {
    return this.ds.query(
      `SELECT id, text, lang, score, "durationMs", "createdAt" FROM pronunciation_attempts
       WHERE "userId" = $1 AND "hasAudio"
       UNION ALL
       SELECT a.id, s.title, 'exam', NULL, NULL, a."answeredAt" ${ATTEMPT_AUDIO}
       ORDER BY "createdAt" DESC LIMIT 200`,
      [userId],
    );
  }

  async recordingAudio(userId: string, id: string): Promise<Buffer> {
    const [row] = await this.ds.query(
      `SELECT audio FROM pronunciation_attempts WHERE "userId" = $1 AND id = $2 AND "hasAudio"
       UNION ALL SELECT a.audio ${ATTEMPT_AUDIO} AND a.id = $2`,
      [userId, id],
    );
    if (!row?.audio) throw new NotFoundException('Không tìm thấy bản ghi');
    return row.audio;
  }

  /** Xóa âm thanh, giữ lại điểm số. */
  async deleteRecordings(userId: string, id?: string) {
    await this.ds.query(
      `UPDATE pronunciation_attempts SET audio = NULL, "hasAudio" = false
       WHERE "userId" = $1 AND ($2::uuid IS NULL OR id = $2)`,
      [userId, id || null],
    );
    await this.ds.query(
      `UPDATE attempt_answers SET audio = NULL, "hasAudio" = false
       WHERE id IN (SELECT a.id ${ATTEMPT_AUDIO} AND ($2::uuid IS NULL OR a.id = $2))`,
      [userId, id || null],
    );
  }

  async sources() {
    const rows = await this.ds.query(
      `SELECT source, license, array_agg(DISTINCT kind) AS "usedFor", sum(n)::int AS count FROM (
         SELECT source, license, CASE kind WHEN 'word' THEN 'Từ vựng' WHEN 'char' THEN 'Chữ Hán'
             WHEN 'grammar' THEN 'Ngữ pháp' WHEN 'sound' THEN 'Phát âm' ELSE 'Câu mẫu' END AS kind, count(*) AS n
         FROM learning_items WHERE "isDeleted" = false AND "ownerUserId" IS NULL AND source IS NOT NULL
         GROUP BY 1, 2, 3
         UNION ALL
         SELECT source, license, 'Từ điển', count(*) FROM vocabularies
         WHERE "isDeleted" = false AND source IS NOT NULL GROUP BY 1, 2
         UNION ALL
         SELECT source, license, 'Truyện', count(*) FROM graded_stories
         WHERE "isDeleted" = false AND source IS NOT NULL GROUP BY 1, 2
         UNION ALL
         SELECT source, license, 'Ngữ pháp', count(*) FROM grammar_topics
         WHERE "isDeleted" = false AND source IS NOT NULL GROUP BY 1, 2
       ) x GROUP BY 1, 2 ORDER BY count DESC`,
    );
    // Thư viện và bộ dữ liệu đi kèm ứng dụng, không nằm trong bảng nội dung.
    const bundled = [
      {
        source: 'Hanzi Writer Data (Make Me a Hanzi)',
        license: 'Arphic Public License',
        url: 'https://github.com/chanind/hanzi-writer-data',
        usedFor: ['Nét chữ Hán'],
        count: null as number | null,
      },
      {
        source: 'pinyin-pro',
        license: 'MIT',
        url: 'https://github.com/zh-lx/pinyin-pro',
        usedFor: ['Pinyin tự sinh'],
        count: null as number | null,
      },
      {
        source: 'ts-fsrs',
        license: 'MIT',
        url: 'https://github.com/open-spaced-repetition/ts-fsrs',
        usedFor: ['Lịch ôn tập'],
        count: null as number | null,
      },
    ];
    return [...rows, ...bundled];
  }

  async readAllNotifications(userId: string) {
    await this.ds.query(
      `UPDATE notifications SET "readAt" = now() WHERE "userId" = $1 AND "readAt" IS NULL AND "isDeleted" = false`,
      [userId],
    );
  }

  async unreadCount(userId: string) {
    const [row] = await this.ds.query(
      `SELECT count(*)::int AS count FROM notifications
       WHERE "userId" = $1 AND "readAt" IS NULL AND "isDeleted" = false`,
      [userId],
    );
    return row;
  }
}
