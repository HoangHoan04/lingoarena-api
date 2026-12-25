import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { addDays, daysBetween, localDate, mondayOf, startOfLocalDay } from '../../platform/helpers';

const DAY_MARKS = [1, 7, 14, 30];
/** Một câu bị coi là khó bất thường khi đủ lượt làm và quá nửa sai. */
const HIGH_ERROR = { minAttempts: 20, rate: 0.5 };
const STUDIED = `a."isDeleted" = false AND (a."pointsEarned" > 0 OR a."studyMinutes" > 0)`;
const SIGNUP_DATE = `(u."createdAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;
/** Tài khoản học thật: bỏ quản trị viên, tài khoản máy và dòng chờ xác thực chưa đăng ký xong. */
const LEARNER = `u."isDeleted" = false AND u."isAdmin" = false AND u.email <> 'bot@lingoarena.com'
  AND EXISTS (SELECT 1 FROM user_profiles p WHERE p."userId" = u.id)`;

@Injectable()
export class AnalyticsService {
  constructor(@Inject(DATA_SOURCE) private readonly ds: DataSource) {}

  async summary() {
    const today = localDate();
    const [[study], [todo], recentReleases, [d7]] = await Promise.all([
      this.ds.query(
        `SELECT (SELECT count(*) FROM user_daily_activities a WHERE a."activityDate" = $1 AND ${STUDIED})::int AS learners,
           (SELECT count(*) FROM learn_sessions WHERE type = 'LESSON' AND "completedAt" >= $2)::int AS lessons,
           (SELECT sum(cost) FROM ai_usage_logs WHERE "createdAt" >= $2) AS "aiCost"`,
        [today, startOfLocalDay(today)],
      ),
      this.ds.query(
        `SELECT (SELECT count(*) FROM content_reviews WHERE status = 'PENDING' AND "isDeleted" = false)::int AS "pendingReview",
           (SELECT min("submittedAt") FROM content_reviews WHERE status = 'PENDING' AND "isDeleted" = false) AS "oldestPendingAt",
           (SELECT count(*) FROM (SELECT "exerciseId" FROM answer_events WHERE attempt = 1 AND NOT "isSkipped"
              GROUP BY 1 HAVING count(*) >= $1 AND avg((NOT correct)::int) >= $2) x)::int AS "highErrorExercises",
           (SELECT count(*) FROM content_audios WHERE status = 'MISSING')::int AS "missingAudio",
           (SELECT count(*) FROM support_tickets WHERE "isDeleted" = false AND "firstRespondedAt" IS NULL
              AND "resolvedAt" IS NULL AND "closedAt" IS NULL)::int AS "newTickets",
           (SELECT count(*) FROM support_tickets WHERE "isDeleted" = false AND "firstRespondedAt" IS NULL
              AND "resolvedAt" IS NULL AND "closedAt" IS NULL AND category = 'PAYMENT')::int AS "newBillingTickets"`,
        [HIGH_ERROR.minAttempts, HIGH_ERROR.rate],
      ),
      this.ds.query(
        `SELECT v.id, v."courseId", c.name AS "courseName", c."toLang", v."versionNo" AS version, v."publishedAt", v."changeCount"
         FROM learn_course_versions v JOIN learn_courses c ON c.id = v."courseId"
         WHERE v."publishedAt" IS NOT NULL ORDER BY v."publishedAt" DESC LIMIT 5`,
      ),
      // Người đăng ký trong 7 ngày của tuần liền trước mốc "đủ 7 ngày", quay lại đúng ngày thứ 7.
      this.ds.query(
        `SELECT count(*)::int AS users, count(*) FILTER (WHERE EXISTS (
             SELECT 1 FROM user_daily_activities a WHERE a."userId" = u.id AND ${STUDIED}
               AND a."activityDate" = ${SIGNUP_DATE} + 7))::int AS back
         FROM users u WHERE ${LEARNER} AND ${SIGNUP_DATE} BETWEEN $1::date - 14 AND $1::date - 8`,
        [today],
      ),
    ]);
    return {
      learnersToday: study.learners,
      lessonsCompletedToday: study.lessons,
      retentionD7: d7.users ? d7.back / d7.users : null,
      aiCostToday: study.aiCost,
      todo,
      recentReleases,
    };
  }

  private async cohorts(today: string, days: number) {
    const first = mondayOf(addDays(today, -days + 1));
    const rows = await this.ds.query(
      `SELECT to_char(date_trunc('week', ${SIGNUP_DATE}), 'YYYY-MM-DD') AS week, count(*)::int AS users,
         ${DAY_MARKS.map(
           day => `count(*) FILTER (WHERE EXISTS (SELECT 1 FROM user_daily_activities a
             WHERE a."userId" = u.id AND ${STUDIED} AND a."activityDate" = ${SIGNUP_DATE} + ${day}))::int AS d${day}`,
         ).join(', ')}
       FROM users u WHERE ${LEARNER} AND ${SIGNUP_DATE} >= $1 GROUP BY 1`,
      [first],
    );
    const byWeek = new Map<string, any>(rows.map((row: any) => [row.week, row]));
    const result = [];
    for (let week = first; week <= today; week = addDays(week, 7)) {
      const row = byWeek.get(week);
      const cohort: Record<string, any> = { weekStart: week, newUsers: row?.users || 0 };
      for (const day of DAY_MARKS) {
        // Chỉ có số khi người đăng ký cuối tuần đó cũng đã qua trọn ngày thứ N.
        const isDue = daysBetween(addDays(week, 6 + day), today) > 0;
        cohort[`d${day}`] = isDue && row ? row[`d${day}`] / row.users : null;
      }
      result.push(cohort);
    }
    return result;
  }

  private async funnel(today: string, days: number) {
    const from = startOfLocalDay(addDays(today, -days + 1));
    const [events, [account]] = await Promise.all([
      this.ds.query(
        `SELECT name, count(DISTINCT COALESCE("anonId", "userId"::text))::int AS count FROM product_events
         WHERE "createdAt" >= $1 AND name = ANY($2) GROUP BY 1`,
        [from, ['app_open', 'course_selected', 'lesson_completed']],
      ),
      this.ds.query(
        `SELECT count(*)::int AS signups, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM user_daily_activities a
             WHERE a."userId" = u.id AND ${STUDIED} AND a."activityDate" = ${SIGNUP_DATE} + 1))::int AS "dayTwo"
         FROM users u WHERE ${LEARNER} AND u."createdAt" >= $1`,
        [from],
      ),
    ]);
    const of = (name: string) => events.find((row: any) => row.name === name)?.count || 0;
    return [
      { step: 'app_open', label: 'Mở trang', count: of('app_open') },
      { step: 'course_selected', label: 'Chọn ngôn ngữ', count: of('course_selected') },
      { step: 'lesson_completed', label: 'Xong bài đầu tiên', count: of('lesson_completed') },
      { step: 'account_created', label: 'Tạo tài khoản', count: account.signups },
      { step: 'day_two', label: 'Học ngày thứ 2', count: account.dayTwo },
    ];
  }

  async analytics(input?: string) {
    const days = [7, 30, 90].includes(Number(input)) ? Number(input) : 30;
    const today = localDate();
    const [cohorts, funnel, experiments] = await Promise.all([
      this.cohorts(today, days),
      this.funnel(today, days),
      this.ds.query(
        `SELECT key, name, "endsAt", CASE WHEN NOT "isEnabled" THEN 'DRAFT'
             WHEN "endsAt" < now() THEN 'ENDED' ELSE 'RUNNING' END AS status
         FROM feature_flags WHERE "isDeleted" = false AND audience = 'PERCENT' ORDER BY "createdAt"`,
      ),
    ]);
    return { days, cohorts, funnel, experiments };
  }
}
