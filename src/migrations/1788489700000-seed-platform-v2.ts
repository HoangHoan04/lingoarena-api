import { MigrationInterface, QueryRunner } from 'typeorm';

const FLAGS: [string, string, boolean][] = [
  ['learning_path', 'Đường học và phiên học 2.0', true],
  ['fsrs', 'Ôn tập theo FSRS', true],
  ['league', 'Giải đấu tuần', true],
  ['course_zh', 'Khóa tiếng Trung', true],
  ['billing', 'Bán gói Plus và Pro', false],
  ['ads', 'Quảng cáo ở gói miễn phí', false],
];

/** Chữ thường có dấu (tiếng Việt, pinyin) và chữ không dấu tương ứng, cùng vị trí. */
const ACCENTED =
  'àáâãäåāăąǎǟǡǻȁȃȧḁạảấầẩẫậắằẳẵặèéêëēĕėęěȅȇȩḕḗḙḛḝẹẻẽếềểễệìíîïĩīĭįǐȉȋḭḯỉịòóôõöōŏőơǒǫǭȍȏȫȭȯȱṍṏṑṓọỏốồổỗộớờởỡợùúûüũūŭůűųưǔǖǘǚǜȕȗṳṵṷṹṻụủứừửữựýÿŷȳẏẙỳỵỷỹďḋḍḏḑḓđ';
const PLAIN =
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaeeeeeeeeeeeeeeeeeeeeeeeeeiiiiiiiiiiiiiiioooooooooooooooooooooooooooooooooouuuuuuuuuuuuuuuuuuuuuuuuuuuuuuyyyyyyyyyyddddddd';

/** Giá để trống: chủ dự án điền trong trang Gói và giá. */
const PLANS: [string, string, string, Record<string, unknown>][] = [
  [
    'FREE',
    'Miễn phí',
    'Học đủ đường học, có giới hạn lượt AI',
    {
      aiExplainPerDay: 5,
      aiChatPerDay: 10,
      pronunciationPerDay: 5,
      mockExamsPerMonth: 1,
      ads: true,
      offline: false,
      detailedReport: false,
    },
  ],
  [
    'PLUS',
    'Plus',
    'Không giới hạn giải thích và chấm phát âm',
    {
      aiExplainPerDay: null,
      aiChatPerDay: 100,
      pronunciationPerDay: null,
      mockExamsPerMonth: 4,
      ads: false,
      offline: true,
      detailedReport: false,
    },
  ],
  [
    'PRO',
    'Pro',
    'Dành cho người luyện thi',
    {
      aiExplainPerDay: null,
      aiChatPerDay: 300,
      pronunciationPerDay: null,
      mockExamsPerMonth: null,
      ads: false,
      offline: true,
      detailedReport: true,
    },
  ],
];

/** mã, tên, kỳ, thước đo, đích, sao thưởng, đối tượng */
const QUESTS: [string, string, string, string, number, number, string][] = [
  ['D_LESSONS_2', 'Hoàn thành 2 bài học', 'DAILY', 'LESSONS', 2, 10, 'ALL'],
  ['D_XP_30', 'Đạt 30 XP', 'DAILY', 'XP', 30, 10, 'ALL'],
  ['D_ACCURACY_1', 'Xong 1 bài với độ chính xác từ 90%', 'DAILY', 'ACCURACY_90', 1, 15, 'ALL'],
  ['D_REVIEW_15', 'Ôn 15 thẻ đến hạn', 'DAILY', 'REVIEW_CARDS', 15, 15, 'HAS_DUE'],
  ['D_LISTENING_5', 'Trả lời đúng 5 câu nghe', 'DAILY', 'LISTENING', 5, 10, 'ALL'],
  ['D_SPEAKING_3', 'Nói đúng 3 câu', 'DAILY', 'SPEAKING', 3, 15, 'ALL'],
  [
    'M_DAILY_30',
    'Hoàn thành 30 nhiệm vụ ngày trong tháng',
    'MONTHLY',
    'DAILY_QUESTS',
    30,
    200,
    'ALL',
  ],
  ['F_XP_400', 'Cùng bạn đạt 400 XP trong tuần', 'FRIEND', 'XP', 400, 50, 'ALL'],
];

/** mã, tên, mô tả, nhóm, thước đo, đích */
const ACHIEVEMENTS: [string, string, string, string, string, number][] = [
  ['V2_LESSON_1', 'Chuyến đầu tiên', 'Hoàn thành bài học đầu tiên', 'LEARNING', 'lessons', 1],
  ['V2_LESSON_50', 'Khách quen', 'Hoàn thành 50 bài học', 'LEARNING', 'lessons', 50],
  ['V2_UNIT_1', 'Qua ga đầu', 'Hoàn thành đơn vị đầu tiên', 'LEARNING', 'units', 1],
  ['V2_UNIT_10', 'Mười ga liền', 'Hoàn thành 10 đơn vị', 'LEARNING', 'units', 10],
  ['V2_WORDS_100', 'Vốn từ 100', 'Học 100 từ', 'LEARNING', 'words', 100],
  ['V2_WORDS_500', 'Vốn từ 500', 'Học 500 từ', 'LEARNING', 'words', 500],
  ['V2_REVIEW_100', 'Nhớ lâu', 'Ôn 100 thẻ', 'LEARNING', 'reviews', 100],
  ['V2_STREAK_7', 'Trọn một tuần', 'Học 7 ngày liên tiếp', 'STREAK', 'streak', 7],
  ['V2_STREAK_30', 'Trọn một tháng', 'Học 30 ngày liên tiếp', 'STREAK', 'streak', 30],
  ['V2_STREAK_100', 'Trăm ngày bền bỉ', 'Học 100 ngày liên tiếp', 'STREAK', 'streak', 100],
  ['V2_ARENA_10', 'Tay đấu', 'Thắng 10 trận đấu trường', 'ARENA', 'arenaWins', 10],
  ['V2_LEAGUE_5', 'Nửa đường lên đỉnh', 'Lên hạng 5 của giải đấu', 'LEAGUE', 'leagueTier', 5],
];

export class SeedPlatformV21788489700000 implements MigrationInterface {
  name = 'SeedPlatformV21788489700000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Tự viết thay cho extension unaccent để không cần quyền cài extension trên máy chủ thật.
    await queryRunner.query(
      `CREATE OR REPLACE FUNCTION la_unaccent(value text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE
       AS $$ SELECT translate(lower(normalize(value, NFC)), '${ACCENTED}', '${PLAIN}') $$`,
    );
    for (const [key, name, isEnabled] of FLAGS) {
      await queryRunner.query(
        `INSERT INTO feature_flags (key, name, "isEnabled", audience) VALUES ($1, $2, $3, 'ALL') ON CONFLICT DO NOTHING`,
        [key, name, isEnabled],
      );
    }
    for (const [i, [code, name, tagline, limits]] of PLANS.entries()) {
      await queryRunner.query(
        `INSERT INTO billing_plans (code, name, tagline, limits, "sortOrder") VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
        [code, name, tagline, JSON.stringify(limits), i],
      );
    }
    for (const quest of QUESTS) {
      await queryRunner.query(
        `INSERT INTO quests (code, title, period, metric, "targetCount", "rewardGems", audience)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
        quest,
      );
    }
    for (const [code, title, description, category, type, value] of ACHIEVEMENTS) {
      await queryRunner.query(
        `INSERT INTO achievements (code, title, description, category, "criteriaJson")
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
        [code, title, description, category, JSON.stringify({ type, value })],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP FUNCTION IF EXISTS la_unaccent(text)');
    await queryRunner.query('DELETE FROM quests WHERE code = ANY($1)', [QUESTS.map(q => q[0])]);
    await queryRunner.query('DELETE FROM achievements WHERE code = ANY($1)', [
      ACHIEVEMENTS.map(a => a[0]),
    ]);
    await queryRunner.query('DELETE FROM billing_plans WHERE code = ANY($1)', [
      PLANS.map(p => p[0]),
    ]);
    await queryRunner.query('DELETE FROM feature_flags WHERE key = ANY($1)', [
      FLAGS.map(f => f[0]),
    ]);
  }
}
