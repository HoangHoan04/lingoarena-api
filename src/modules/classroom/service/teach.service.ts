import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { enumData } from '~/common/enums/base.enum';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import {
  AssignmentEntity,
  AssignmentSubmissionEntity,
  ClassroomAnnouncementEntity,
  ClassroomEntity,
  ClassroomMemberEntity,
  MediaAssetEntity,
} from '~/entities';
import { AiService } from '../../ai/service';
import { GradeAttemptAnswerDto } from '../../assessment/dto';
import { AssessmentService } from '../../assessment/service';
import { PeopleService } from '../../engagement/service';
import { SKILL_BY_TYPE } from '../../exercise/core';
import { addDays, daysBetween, localDate, mondayOf, startOfLocalDay } from '../../platform/helpers';
import { PlatformService } from '../../platform/service';
import { UploadFileService } from '../../upload-file/upload-file.service';
import { ClassroomSettingsDto, GradeSubmissionDto, TeachAssignmentDto } from '../dto';

const INACTIVE_DAYS = 5;
/** Loại bài hệ thống tự ghi nhận khi người học làm xong, giáo viên không phải chấm. */
const UNIT_TYPE = 'learn_unit';
const RESOURCE_TABLE: Record<string, string> = {
  [UNIT_TYPE]: 'learn_units',
  assessment: 'assessments',
  lesson: 'lessons',
  vocabulary_deck: 'vocabulary_decks',
};
const FREE_TYPES = ['writing', 'speaking', 'custom_task'];
const STUDIED = `a."isDeleted" = false AND (a."pointsEarned" > 0 OR a."studyMinutes" > 0)`;

/** Phần lớp học 2.0: bảng tin, giao bài, chấm bài, báo cáo cho giáo viên. */
@Injectable()
export class TeachService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly people: PeopleService,
    private readonly platform: PlatformService,
    private readonly ai: AiService,
    private readonly assessment: AssessmentService,
    private readonly uploads: UploadFileService,
  ) {}

  private assignments() {
    return this.ds.getRepository(AssignmentEntity);
  }

  private submissions() {
    return this.ds.getRepository(AssignmentSubmissionEntity);
  }

  private async classroom(id: string): Promise<ClassroomEntity> {
    const row = await this.ds.getRepository(ClassroomEntity).findOneBy({ id, isDeleted: false });
    if (!row) throw new NotFoundException('Không tìm thấy lớp học');
    return row;
  }

  /** Người ngoài lớp nhận cùng lỗi như lớp không tồn tại, để không dò được lớp nào có thật. */
  private async taught(id: string, user: UserDto) {
    const row = await this.classroom(id);
    if (row.teacherUserId !== user.id) throw new NotFoundException('Không tìm thấy lớp học');
    return row;
  }

  private async memberIds(classroomId: string): Promise<string[]> {
    const rows = await this.ds
      .getRepository(ClassroomMemberEntity)
      .find({ where: { classroomId, isDeleted: false, status: 'active' } });
    return rows.map(row => row.userId);
  }

  private async joined(id: string, user: UserDto) {
    const row = await this.classroom(id);
    if (row.teacherUserId !== user.id && !(await this.memberIds(id)).includes(user.id)) {
      throw new NotFoundException('Không tìm thấy lớp học');
    }
    return row;
  }

  async leave(id: string, user: UserDto) {
    const result = await this.ds
      .getRepository(ClassroomMemberEntity)
      .update(
        { classroomId: id, userId: user.id, isDeleted: false },
        { status: 'left', leftAt: new Date(), isDeleted: true, deletedAt: new Date() },
      );
    if (!result.affected) throw new NotFoundException('Bạn không ở trong lớp này');
  }

  // ---------- Bảng tin ----------

  async announcements(id: string, user: UserDto) {
    await this.joined(id, user);
    const rows = await this.ds.getRepository(ClassroomAnnouncementEntity).find({
      where: { classroomId: id, isDeleted: false },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    const people = await this.people.map(rows.map(row => row.authorUserId));
    return rows.map(row => ({
      id: row.id,
      title: row.title,
      content: row.content,
      createdAt: row.createdAt,
      author: people.get(row.authorUserId) || null,
    }));
  }

  async announce(id: string, body: { title: string; content: string }, user: UserDto) {
    const classroom = await this.taught(id, user);
    await this.ds.getRepository(ClassroomAnnouncementEntity).insert({
      classroomId: id,
      authorUserId: user.id,
      title: body.title.trim(),
      content: body.content.trim(),
      createdBy: user.id,
    });
    for (const userId of await this.memberIds(id)) {
      await this.platform.notify(
        userId,
        'CLASSROOM',
        `${classroom.name}: ${body.title.trim()}`.slice(0, 200),
        body.content.trim().slice(0, 200),
        `/classes/${id}`,
      );
    }
    return this.announcements(id, user);
  }

  // ---------- Bài tập ----------

  /**
   * Bài "học đơn vị" và "làm đề" có kết quả sẵn trong hệ thống: ghi thành bài nộp khi có người
   * xem, nhờ vậy người học không phải bấm nộp lại lần nữa.
   */
  private async sync(classroomId: string) {
    await this.ds.query(
      `INSERT INTO assignment_submissions ("assignmentId", "userId", status, score, "submittedAt", "gradedAt", "createdBy")
       SELECT a.id, m."userId", 'graded', round(a."maxScore" * (p."lastTest"->>'accuracy')::numeric / 100, 2),
         p."completedAt", p."completedAt", 'system'
       FROM assignments a
       JOIN classroom_members m ON m."classroomId" = a."classroomId" AND m."isDeleted" = false
       JOIN user_unit_progress p ON p."unitId" = a."resourceId" AND p."userId" = m."userId"
         AND p."completedAt" IS NOT NULL AND p."isSkipped" = false
       WHERE a."classroomId" = $1 AND a."isDeleted" = false AND a."assignmentType" = $2
         AND (a."targetUserIds" IS NULL OR a."targetUserIds" ? m."userId"::text)
       ON CONFLICT ("assignmentId", "userId") WHERE "isDeleted" = false DO NOTHING`,
      [classroomId, UNIT_TYPE],
    );
    await this.ds.query(
      `INSERT INTO assignment_submissions ("assignmentId", "userId", "assessmentAttemptId", status, "submittedAt", "createdBy")
       SELECT DISTINCT ON (a.id, m."userId") a.id, m."userId", t.id,
         CASE WHEN a."dueAt" < t."submittedAt" THEN 'late' ELSE 'submitted' END, t."submittedAt", 'system'
       FROM assignments a
       JOIN classroom_members m ON m."classroomId" = a."classroomId" AND m."isDeleted" = false
       JOIN assessment_attempts t ON t."assessmentId" = a."resourceId" AND t."userId" = m."userId"
         AND t."submittedAt" >= a."createdAt" AND t."isDeleted" = false
       WHERE a."classroomId" = $1 AND a."isDeleted" = false AND a."assignmentType" = 'assessment'
         AND (a."targetUserIds" IS NULL OR a."targetUserIds" ? m."userId"::text)
       ORDER BY a.id, m."userId", t."submittedAt"
       ON CONFLICT ("assignmentId", "userId") WHERE "isDeleted" = false DO NOTHING`,
      [classroomId],
    );
  }

  private async resourceTitle(type: string, id?: string): Promise<string | null> {
    const table = RESOURCE_TABLE[type];
    if (!table || !id) return null;
    const column = table === 'learn_units' ? 'name' : 'title';
    const [row] = await this.ds.query(
      `SELECT "${column}" AS title FROM ${table} WHERE id = $1 AND "isDeleted" = false`,
      [id],
    );
    return row?.title || null;
  }

  async teachAssignments(id: string, user: UserDto) {
    await this.taught(id, user);
    await this.sync(id);
    const members = await this.memberIds(id);
    const rows = await this.assignments().find({
      where: { classroomId: id, isDeleted: false },
      order: { dueAt: 'DESC' },
    });
    const counts = rows.length
      ? await this.ds.query(
          `SELECT "assignmentId", count(*)::int AS submitted, count(*) FILTER (WHERE status = 'graded')::int AS graded
           FROM assignment_submissions WHERE "assignmentId" = ANY($1) AND "userId" = ANY($2) AND "isDeleted" = false GROUP BY 1`,
          [rows.map(row => row.id), members],
        )
      : [];
    return rows.map(row => {
      const count = counts.find((item: any) => item.assignmentId === row.id);
      return {
        id: row.id,
        title: row.title,
        description: row.description,
        assignmentType: row.assignmentType,
        resourceId: row.resourceId || null,
        dueAt: row.dueAt,
        maxScore: Number(row.maxScore || 0),
        submitted: count?.submitted || 0,
        graded: count?.graded || 0,
        total: row.targetUserIds
          ? row.targetUserIds.filter(item => members.includes(item)).length
          : members.length,
      };
    });
  }

  async createAssignment(id: string, dto: TeachAssignmentDto, user: UserDto) {
    await this.taught(id, user);
    const type = dto.assignmentType === 'unit' ? UNIT_TYPE : dto.assignmentType;
    if (!RESOURCE_TABLE[type] && !FREE_TYPES.includes(type)) {
      throw new BusinessException('Loại bài tập không hợp lệ');
    }
    if (RESOURCE_TABLE[type] && !(await this.resourceTitle(type, dto.resourceId))) {
      throw new BusinessException('Chưa chọn nội dung cần giao');
    }
    if (new Date(dto.dueAt) <= new Date()) throw new BusinessException('Hạn nộp phải ở tương lai');
    const members = await this.memberIds(id);
    const targets = dto.userIds?.length ? [...new Set(dto.userIds)] : null;
    if (targets?.some(userId => !members.includes(userId))) {
      throw new BusinessException('Có học viên không ở trong lớp');
    }
    const row = await this.assignments().save(
      this.assignments().create({
        classroomId: id,
        title: dto.title.trim(),
        description: dto.description,
        assignmentType: type,
        resourceId: dto.resourceId,
        dueAt: new Date(dto.dueAt),
        maxScore: dto.maxScore ?? 10,
        allowLate: dto.allowLate ?? true,
        targetUserIds: targets,
        createdByUserId: user.id,
        createdBy: user.id,
      }),
    );
    for (const userId of targets || members) {
      await this.platform.notify(
        userId,
        'assignment_due',
        row.title,
        `Bài tập mới: ${row.title}`,
        `/classes/${id}`,
      );
    }
    return (await this.teachAssignments(id, user)).find(item => item.id === row.id);
  }

  private async attachments(submissionIds: string[]) {
    if (!submissionIds.length) return new Map<string, any[]>();
    const rows = await this.ds.query(
      `SELECT t."ownerId", m.id, m."originalFilename" AS name, m."publicUrl" AS url, m."mimeType"
       FROM media_attachments t JOIN media_assets m ON m.id = t."mediaAssetId"
       WHERE t."ownerType" = 'AssignmentSubmissionEntity' AND t."ownerId" = ANY($1)
         AND t."isDeleted" = false AND m."isDeleted" = false ORDER BY t."sortOrder"`,
      [submissionIds],
    );
    const map = new Map<string, any[]>();
    for (const { ownerId, ...file } of rows) map.set(ownerId, [...(map.get(ownerId) || []), file]);
    return map;
  }

  private submissionView(row: AssignmentSubmissionEntity, files: Map<string, any[]>) {
    return {
      id: row.id,
      status: row.status,
      submittedAt: row.submittedAt,
      contentText: row.contentText || undefined,
      assessmentAttemptId: row.assessmentAttemptId || undefined,
      attachments: files.get(row.id) || [],
      score: row.score === null || row.score === undefined ? null : Number(row.score),
      teacherFeedback: row.teacherFeedback || undefined,
      criteria: row.criteriaJson || undefined,
      gradedAt: row.gradedAt || undefined,
    };
  }

  /** Bài tập và bài nộp của chính người học. */
  async assignment(id: string, user: UserDto) {
    const row = await this.assignments().findOneBy({ id, isDeleted: false });
    if (!row) throw new NotFoundException('Không tìm thấy bài tập');
    const classroom = await this.joined(row.classroomId, user);
    const isTeacher = classroom.teacherUserId === user.id;
    if (!isTeacher && row.targetUserIds && !row.targetUserIds.includes(user.id)) {
      throw new NotFoundException('Không tìm thấy bài tập');
    }
    await this.sync(row.classroomId);
    const mine = await this.submissions().findOneBy({
      assignmentId: id,
      userId: user.id,
      isDeleted: false,
    });
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      assignmentType: row.assignmentType,
      resourceId: row.resourceId || null,
      resourceTitle: await this.resourceTitle(row.assignmentType, row.resourceId),
      dueAt: row.dueAt,
      maxScore: Number(row.maxScore || 0),
      allowLate: row.allowLate,
      classroom: { id: classroom.id, name: classroom.name },
      teacher: await this.people.one(classroom.teacherUserId),
      submission: mine ? this.submissionView(mine, await this.attachments([mine.id])) : null,
    };
  }

  private async taughtAssignment(id: string, user: UserDto) {
    const row = await this.assignments().findOneBy({ id, isDeleted: false });
    if (!row) throw new NotFoundException('Không tìm thấy bài tập');
    await this.taught(row.classroomId, user);
    return row;
  }

  async assignmentSubmissions(id: string, user: UserDto) {
    const assignment = await this.taughtAssignment(id, user);
    await this.sync(assignment.classroomId);
    const members = (await this.memberIds(assignment.classroomId)).filter(
      userId => !assignment.targetUserIds || assignment.targetUserIds.includes(userId),
    );
    const rows = await this.submissions().findBy({ assignmentId: id, isDeleted: false });
    const [people, files] = await Promise.all([
      this.people.map(members),
      this.attachments(rows.map(row => row.id)),
    ]);
    const isOver = assignment.dueAt < new Date();
    return members.map(userId => {
      const row = rows.find(item => item.userId === userId);
      const person = people.get(userId) || { userId, name: 'Người học' };
      if (!row) return { person, status: isOver ? 'missing' : 'pending', attachments: [] };
      return {
        person,
        ...this.submissionView(row, files),
        aiSuggestion: row.aiSuggestionJson || undefined,
      };
    });
  }

  private async submission(id: string, user: UserDto) {
    const row = await this.submissions().findOneBy({ id, isDeleted: false });
    if (!row) throw new NotFoundException('Không tìm thấy bài nộp');
    return { row, assignment: await this.taughtAssignment(row.assignmentId, user) };
  }

  /** AI chỉ gợi ý; điểm chỉ được lưu khi giáo viên bấm trả bài. */
  async suggest(id: string, user: UserDto) {
    const { row, assignment } = await this.submission(id, user);
    if (!row.contentText?.trim()) {
      throw new BusinessException('Bài này không có nội dung chữ để AI đọc');
    }
    const maxScore = Number(assignment.maxScore || 10);
    const result = await this.ai.json({
      feature: 'suggest_grading',
      userId: user.id,
      values: {
        question: [assignment.title, assignment.description].filter(Boolean).join('\n'),
        maxScore,
        answer: row.contentText,
      },
    });
    const score = Number(result?.score);
    if (!result || !Number.isFinite(score)) return { available: false };
    const suggestion = {
      score: Math.min(Math.max(score, 0), maxScore),
      comment: String(result.comment || '').slice(0, 2000),
      corrections: (Array.isArray(result.corrections) ? result.corrections : [])
        .slice(0, 20)
        .map((item: any) => ({
          wrong: String(item?.wrong || ''),
          right: String(item?.right || ''),
          note: String(item?.note || ''),
        })),
    };
    await this.submissions().update({ id }, { aiSuggestionJson: suggestion as any });
    return { available: true, ...suggestion };
  }

  async grade(id: string, dto: GradeSubmissionDto, user: UserDto) {
    const { row, assignment } = await this.submission(id, user);
    const maxScore = Number(assignment.maxScore || 0);
    if (maxScore && dto.score > maxScore) {
      throw new BusinessException(`Điểm tối đa của bài là ${maxScore}`);
    }
    await this.submissions().update(
      { id },
      {
        score: dto.score,
        teacherFeedback: dto.feedback,
        criteriaJson: dto.criteria as any,
        status: 'graded',
        gradedAt: new Date(),
        updatedBy: user.id,
      },
    );
    await this.platform.notify(
      row.userId,
      'assignment_graded',
      `Đã có điểm: ${assignment.title}`,
      dto.feedback?.slice(0, 200) || `Bạn được ${dto.score}${maxScore ? `/${maxScore}` : ''} điểm`,
      `/classes/${assignment.classroomId}`,
    );
    const saved = await this.submissions().findOneBy({ id });
    return this.submissionView(saved, await this.attachments([id]));
  }

  private async submittedAttempt(id: string, user: UserDto) {
    const { row, assignment } = await this.submission(id, user);
    if (!row.assessmentAttemptId) throw new BusinessException('Bài nộp này không phải bài làm đề');
    return { attemptId: row.assessmentAttemptId, assignment };
  }

  /** Câu nói, câu viết trong bài làm đề của học viên. `suggestedScore` theo thang điểm của bài tập. */
  async attemptAnswers(id: string, user: UserDto) {
    const { attemptId, assignment } = await this.submittedAttempt(id, user);
    const { isGraded, ...attempt } = await this.assessment.subjectiveAnswers(attemptId);
    const ratio = attempt.maxTotal ? attempt.totalScore / attempt.maxTotal : 0;
    const maxScore = Number(assignment.maxScore || 10);
    return {
      ...attempt,
      suggestedScore: isGraded ? Math.round(ratio * maxScore * 100) / 100 : null,
    };
  }

  /** Chấm từng câu; điểm của bài tập vẫn do giáo viên trả riêng ở `grade`. */
  async gradeAttemptAnswer(
    id: string,
    attemptQuestionId: string,
    dto: GradeAttemptAnswerDto,
    user: UserDto,
  ) {
    const { attemptId } = await this.submittedAttempt(id, user);
    await this.assessment.gradeAnswer(attemptId, attemptQuestionId, dto, user);
    return this.attemptAnswers(id, user);
  }

  // ---------- Theo dõi lớp ----------

  /** Bài đã tới hạn mà từng người được giao, kèm nộp đúng hạn hay chưa. */
  private dueRows(classroomId: string, from: Date | null, to: Date) {
    return this.ds.query(
      `SELECT m."userId", count(*)::int AS due,
         count(*) FILTER (WHERE s."submittedAt" <= a."dueAt")::int AS "onTime",
         count(*) FILTER (WHERE s.id IS NULL)::int AS missing,
         avg(CASE WHEN a."maxScore" > 0 THEN 100 * s.score / a."maxScore" END)::float AS average
       FROM assignments a
       JOIN classroom_members m ON m."classroomId" = a."classroomId" AND m."isDeleted" = false AND m.status = 'active'
       LEFT JOIN assignment_submissions s ON s."assignmentId" = a.id AND s."userId" = m."userId" AND s."isDeleted" = false
       WHERE a."classroomId" = $1 AND a."isDeleted" = false AND a."dueAt" < LEAST($3, now())
         AND ($2::timestamptz IS NULL OR a."dueAt" >= $2) AND a."dueAt" >= m."joinedAt"
         AND (a."targetUserIds" IS NULL OR a."targetUserIds" ? m."userId"::text)
       GROUP BY 1`,
      [classroomId, from, to],
    ) as Promise<
      { userId: string; due: number; onTime: number; missing: number; average: number | null }[]
    >;
  }

  async overview(id: string, user: UserDto) {
    const classroom = await this.taught(id, user);
    await this.sync(id);
    const members = await this.memberIds(id);
    const today = localDate();
    const [active, due, [pending], weakPoints, joinedRows] = await Promise.all([
      this.ds.query(
        `SELECT "userId", max("activityDate")::text AS last FROM user_daily_activities a
         WHERE "userId" = ANY($1) AND ${STUDIED} GROUP BY 1`,
        [members],
      ),
      this.dueRows(id, null, new Date()),
      this.ds.query(
        `SELECT count(*)::int AS n FROM assignment_submissions s JOIN assignments a ON a.id = s."assignmentId"
         WHERE a."classroomId" = $1 AND a."isDeleted" = false AND s."isDeleted" = false
           AND s.status IN ('submitted', 'late') AND a."assignmentType" <> 'assessment'`,
        [id],
      ),
      this.ds.query(
        `SELECT i.key AS title, i.language, count(*)::int AS attempts, avg((NOT e.correct)::int)::float AS "errorRate"
         FROM answer_events e CROSS JOIN LATERAL jsonb_array_elements_text(e."itemIds") x(id)
         JOIN learning_items i ON i.id = x.id::uuid
         WHERE e."userId" = ANY($1) AND e.attempt = 1 AND NOT e."isSkipped" AND e."createdAt" > now() - interval '30 days'
         GROUP BY i.id HAVING count(*) >= 5 AND avg((NOT e.correct)::int) >= 0.3
         ORDER BY 4 DESC, 3 DESC LIMIT 5`,
        [members],
      ),
      this.ds.query(
        `SELECT "userId", ("joinedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS joined
         FROM classroom_members WHERE "classroomId" = $1 AND "isDeleted" = false`,
        [id],
      ),
    ]);
    const lastBy = new Map<string, string>(active.map((row: any) => [row.userId, row.last]));
    const joinedBy = new Map<string, string>(
      joinedRows.map((row: any) => [row.userId, row.joined]),
    );
    const people = await this.people.map(members);
    const attention: { person: any; reason: string; value: number }[] = [];
    for (const userId of members) {
      const person = people.get(userId) || { userId, name: 'Người học' };
      // Chưa học buổi nào thì đếm từ ngày vào lớp.
      const idle = daysBetween(lastBy.get(userId) || joinedBy.get(userId) || today, today);
      const missing = due.find(row => row.userId === userId)?.missing || 0;
      if (missing) attention.push({ person, reason: 'OVERDUE', value: missing });
      if (idle >= INACTIVE_DAYS) attention.push({ person, reason: 'INACTIVE', value: idle });
    }
    const totalDue = due.reduce((sum, row) => sum + row.due, 0);
    const weekAgo = addDays(today, -6);
    return {
      classroom: {
        id,
        name: classroom.name,
        code: classroom.code,
        status: classroom.status,
        showRanking: classroom.showRanking,
        ...this.info(classroom),
      },
      memberCount: members.length,
      activeThisWeek: active.filter((row: any) => row.last >= weekAgo).length,
      onTimeRate: totalDue ? due.reduce((sum, row) => sum + row.onTime, 0) / totalDue : null,
      pendingGrading: pending.n,
      attention: attention.sort((a, b) => b.value - a.value).slice(0, 20),
      weakPoints,
    };
  }

  async remind(id: string, body: { userId: string; message?: string }, user: UserDto) {
    const classroom = await this.taught(id, user);
    if (!(await this.memberIds(id)).includes(body.userId)) {
      throw new NotFoundException('Học viên không ở trong lớp');
    }
    const [recent] = await this.ds.query(
      `SELECT 1 FROM notifications WHERE "userId" = $1 AND type = 'CLASSROOM_REMIND' AND "actionUrl" = $2
         AND "createdAt" > now() - interval '12 hours' LIMIT 1`,
      [body.userId, `/classes/${id}`],
    );
    if (recent) throw new BusinessException('Bạn vừa nhắc học viên này, thử lại sau nhé');
    await this.platform.notify(
      body.userId,
      'CLASSROOM_REMIND',
      `Lời nhắc từ lớp ${classroom.name}`.slice(0, 200),
      body.message?.trim().slice(0, 500) || 'Giáo viên nhắc bạn quay lại học và nộp bài còn thiếu.',
      `/classes/${id}`,
    );
  }

  async report(id: string, input: string | undefined, user: UserDto) {
    await this.taught(id, user);
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(input || '') ? input : localDate().slice(0, 7);
    const first = `${month}-01`;
    const next = `${addDays(first, 32).slice(0, 7)}-01`;
    const [from, to] = [startOfLocalDay(first), startOfLocalDay(next)];
    await this.sync(id);
    const members = await this.memberIds(id);
    const [due, study, units, skills, people] = await Promise.all([
      this.dueRows(id, from, to),
      this.ds.query(
        `SELECT "userId", sum("studyMinutes")::int AS minutes FROM user_daily_activities
         WHERE "userId" = ANY($1) AND "isDeleted" = false AND "activityDate" >= $2 AND "activityDate" < $3 GROUP BY 1`,
        [members, first, next],
      ),
      this.ds.query(
        `SELECT "userId", count(*)::int AS units FROM user_unit_progress
         WHERE "userId" = ANY($1) AND "isSkipped" = false AND "completedAt" >= $2 AND "completedAt" < $3 GROUP BY 1`,
        [members, from, to],
      ),
      this.ds.query(
        `SELECT DISTINCT ON ("userId") "userId", code FROM (
           SELECT "userId", ${SKILL_BY_TYPE} AS code, count(*) AS n, avg(correct::int) AS rate FROM answer_events
           WHERE "userId" = ANY($1) AND attempt = 1 AND NOT "isSkipped" AND "createdAt" >= $2 AND "createdAt" < $3
           GROUP BY 1, 2 HAVING count(*) >= 10) x
         WHERE rate < 0.9 ORDER BY "userId", rate`,
        [members, from, to],
      ),
      this.people.map(members),
    ]);
    const of = (rows: any[], userId: string) => rows.find(row => row.userId === userId);
    return members.map(userId => {
      const own = of(due, userId);
      return {
        person: people.get(userId) || { userId, name: 'Người học' },
        unitsCompleted: of(units, userId)?.units || 0,
        minutes: of(study, userId)?.minutes || 0,
        onTimeRate: own?.due ? own.onTime / own.due : null,
        averageScore: own?.average === null || !own ? null : Math.round(own.average),
        weakest: of(skills, userId)?.code,
      };
    });
  }

  /** Số liệu mỗi lớp cho trang "Lớp của tôi". Giáo viên không có tỉ lệ nộp đúng hạn của riêng mình. */
  async summary(classroomId: string, user: UserDto) {
    await this.sync(classroomId);
    const [{ teacher, count, info }, due, [open]] = await Promise.all([
      this.describe(classroomId),
      this.dueRows(classroomId, null, new Date()),
      this.ds.query(
        `SELECT count(*)::int AS n, min(a."dueAt") AS next FROM assignments a
         JOIN classrooms c ON c.id = a."classroomId"
         WHERE a."classroomId" = $1 AND a."isDeleted" = false AND a."dueAt" > now()
           AND (c."teacherUserId" = $2 OR (
             (a."targetUserIds" IS NULL OR a."targetUserIds" ? $2::text)
             AND NOT EXISTS (SELECT 1 FROM assignment_submissions s
               WHERE s."assignmentId" = a.id AND s."userId" = $2 AND s."isDeleted" = false)))`,
        [classroomId, user.id],
      ),
    ]);
    const own = due.find(row => row.userId === user.id);
    return {
      ...info,
      teacher,
      memberCount: count,
      openAssignments: open.n,
      nextDueAt: open.next,
      onTimeRate: own?.due ? own.onTime / own.due : null,
    };
  }

  /** XP tuần này trong lớp. Trả null cho học viên khi giáo viên tắt; giáo viên vẫn xem được. */
  async ranking(id: string, user: UserDto) {
    const classroom = await this.joined(id, user);
    const isTeacher = classroom.teacherUserId === user.id;
    if (!isTeacher && !classroom.showRanking) return null;
    await this.sync(id);
    const members = await this.memberIds(id);
    const [xp, due, people] = await Promise.all([
      this.ds.query(
        `SELECT m.id AS "userId", COALESCE(sum(a."pointsEarned"), 0)::int AS xp
         FROM unnest($1::uuid[]) m(id)
         LEFT JOIN user_settings c ON c."userId" = m.id
         LEFT JOIN user_daily_activities a ON a."userId" = m.id AND a."isDeleted" = false AND a."activityDate" >= $2::date
         WHERE $4 OR m.id = $3 OR COALESCE(c.data->'privacy'->>'publicLeaderboard', 'true') <> 'false'
         GROUP BY 1 ORDER BY xp DESC, 1`,
        [members, mondayOf(localDate()), user.id, isTeacher],
      ),
      this.dueRows(id, null, new Date()),
      this.people.map(members),
    ]);
    return xp.map((row: { userId: string; xp: number }) => {
      const own = due.find(item => item.userId === row.userId);
      return {
        person: people.get(row.userId) || { userId: row.userId, name: 'Người học' },
        xp: row.xp,
        onTimeRate: own?.due ? own.onTime / own.due : null,
        isMe: row.userId === user.id,
      };
    });
  }

  async updateSettings(id: string, dto: ClassroomSettingsDto, user: UserDto) {
    const classroom = await this.taught(id, user);
    if (dto.showRanking != null) classroom.showRanking = dto.showRanking;
    if (dto.meetingLink !== undefined) classroom.meetingLink = dto.meetingLink;
    if (dto.schedule !== undefined) {
      const text = dto.schedule?.trim();
      classroom.scheduleJson = text ? [{ text }] : null;
    }
    if (dto.syllabus !== undefined) {
      classroom.syllabusJson =
        dto.syllabus?.map(({ week, topic, status }) => ({ week, topic: topic.trim(), status })) ||
        null;
    }
    classroom.updatedBy = user.id;
    await this.ds.getRepository(ClassroomEntity).save(classroom);
    return { showRanking: classroom.showRanking, ...this.info(classroom) };
  }

  /** Phần giáo viên tự khai cho lớp. `scheduleJson` là mảng, lịch dạng chữ nằm ở `text`. */
  private info(classroom: ClassroomEntity) {
    const lines = (classroom.scheduleJson || []).map(item => item.text).filter(Boolean);
    return {
      meetingLink: classroom.meetingLink || null,
      schedule: lines.join(', ') || null,
      syllabus: classroom.syllabusJson || [],
    };
  }

  /** Nhận tệp cho bài sắp nộp; tệp chỉ gắn vào bài khi gọi nộp bài với id này. */
  async uploadFile(id: string, file: Express.Multer.File, user: UserDto) {
    const assignment = await this.assignments().findOneBy({ id, isDeleted: false });
    if (!assignment) throw new NotFoundException('Không tìm thấy bài tập');
    if (
      !(await this.memberIds(assignment.classroomId)).includes(user.id) ||
      (assignment.targetUserIds && !assignment.targetUserIds.includes(user.id))
    ) {
      throw new NotFoundException('Không tìm thấy bài tập');
    }
    if (!file) throw new BusinessException('Chưa chọn tệp');
    if (assignment.dueAt < new Date() && !assignment.allowLate) {
      throw new BusinessException('Đã quá hạn nộp bài');
    }
    const uploaded = await this.uploads.uploadSingle(file);
    // Trình duyệt gửi tên tệp bằng UTF-8 nhưng thư viện đọc thành latin1.
    const name = Buffer.from(file.originalname, 'latin1').toString('utf8').slice(0, 255);
    const kind = file.mimetype.split('/')[0].toUpperCase();
    const { AUDIO, VIDEO, IMAGE, DOCUMENT } = enumData.MEDIA_ASSET_TYPE;
    const types: string[] = [AUDIO.code, VIDEO.code, IMAGE.code];
    const asset = await this.ds.getRepository(MediaAssetEntity).save({
      ownerId: user.id,
      assetType: types.includes(kind) ? kind : DOCUMENT.code,
      storageProvider: uploaded.storage,
      storageKey: uploaded.fileName,
      publicUrl: uploaded.fileUrl,
      originalFilename: name,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      visibility: enumData.VISIBILITY.PRIVATE.code,
      createdBy: user.id,
    });
    return { id: asset.id, name, url: uploaded.fileUrl };
  }

  /** Tên học viên và giáo viên cho trang lớp; học viên chỉ thấy số người. */
  async describe(classroomId: string) {
    const classroom = await this.classroom(classroomId);
    const members = await this.ds
      .getRepository(ClassroomMemberEntity)
      .findBy({ classroomId, isDeleted: false });
    const people = await this.people.map([
      classroom.teacherUserId,
      ...members.map(row => row.userId),
    ]);
    return {
      teacher: people.get(classroom.teacherUserId) || null,
      people,
      count: members.length,
      info: this.info(classroom),
    };
  }

  mySubmissions(assignmentIds: string[], userId: string) {
    return this.submissions().findBy({
      assignmentId: In(assignmentIds),
      userId,
      isDeleted: false,
    });
  }
}
