import { Injectable, NotFoundException } from '@nestjs/common';
import { FindOptionsWhere, In, MoreThan, Not } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { enumData } from '~/common/enums/base.enum';
import { transformKeys } from '~/common/helpers';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import {
  ArenaMatchEntity,
  ArenaMatchParticipantEntity,
  ArenaQueueTicketEntity,
  ArenaRatingEntity,
  QuestionEntity,
} from '~/entities';
import {
  ArenaChallengeRepo,
  ArenaMatchAnswerRepo,
  ArenaMatchParticipantRepo,
  ArenaMatchQuestionRepo,
  ArenaMatchRepo,
  ArenaQueueTicketRepo,
  ArenaRatingRepo,
  QuestionRepo,
  UserRepo,
} from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { PeopleService } from '../../engagement/service';
import { GamificationService } from '../../gamification/service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { PlatformService } from '../../platform/service';
import {
  AUTO_GRADE_TYPES,
  deriveCorrectAnswer,
  gradeAnswer,
} from '../../question/helpers/question.helper';
import {
  CreateArenaChallengeDto,
  FilterArenaDto,
  PracticeMatchDto,
  QueueArenaDto,
  SubmitArenaAnswerDto,
} from '../dto';
import {
  answerPoints,
  BOT_LEVELS,
  BotLevel,
  eloWindow,
  settleOutcomes,
} from '../helpers/arena.rules';

const QUEUE_TTL_MS = 60_000;
const BOT_EMAIL = 'bot@lingoarena.com';

type QuestionSnapshot = {
  questionId: string;
  questionType: string;
  prompt: string;
  instructions?: string;
  contentJson?: Record<string, unknown>;
  correctAnswerJson?: Record<string, unknown>;
  options: Array<{
    optionKey: string;
    content: string;
    isCorrect?: boolean;
    feedback?: string;
    sortOrder?: number;
  }>;
};

type StructureIdInput = { examStructureId?: string; examSkillId?: string };

@Injectable()
export class ArenaService {
  constructor(
    private readonly arenaRatingRepo: ArenaRatingRepo,
    private readonly arenaMatchRepo: ArenaMatchRepo,
    private readonly arenaMatchQuestionRepo: ArenaMatchQuestionRepo,
    private readonly arenaMatchParticipantRepo: ArenaMatchParticipantRepo,
    private readonly arenaMatchAnswerRepo: ArenaMatchAnswerRepo,
    private readonly arenaQueueTicketRepo: ArenaQueueTicketRepo,
    private readonly arenaChallengeRepo: ArenaChallengeRepo,
    private readonly questionRepo: QuestionRepo,
    private readonly userRepo: UserRepo,
    private readonly gamificationService: GamificationService,
    private readonly i18n: I18nCustomService,
    private readonly actionLogService: ActionLogService,
    private readonly people: PeopleService,
    private readonly platform: PlatformService,
  ) {}

  private actorName(user: UserDto) {
    return user.fullName || user.name || user.username || user.email || 'Admin';
  }

  private async writeLog(
    user: UserDto,
    actionType: string,
    entityType: string,
    entityId: string,
    description: string,
  ) {
    await this.actionLogService.create({
      entityId,
      entityType,
      actionType,
      createdBy: user.id,
      actorCode: user.username || user.email || user.id,
      actorName: this.actorName(user),
      description,
      dataBefore: '{}',
      dataAfter: '{}',
    });
  }

  private resolveExamStructureId(input?: string | StructureIdInput) {
    const id = typeof input === 'string' ? input : input?.examStructureId || input?.examSkillId;
    if (!id) throw new BusinessException('examStructureId is required');
    return id;
  }

  private snapshotQuestion(question: QuestionEntity): QuestionSnapshot {
    const options = (question.options || [])
      .slice()
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .map(item => ({
        optionKey: item.optionKey,
        content: item.content,
        isCorrect: Boolean(item.isCorrect),
        feedback: item.feedback,
        sortOrder: item.sortOrder || 0,
      }));
    return {
      questionId: question.id,
      questionType: question.questionType,
      prompt: question.prompt || '',
      instructions: question.instructions,
      contentJson: question.contentJson,
      correctAnswerJson: question.correctAnswerJson,
      options,
    };
  }

  private publicSnapshot(snapshot: QuestionSnapshot, publicOnly: boolean) {
    if (!publicOnly) return snapshot;
    return {
      ...snapshot,
      correctAnswerJson: undefined,
      options: (snapshot.options || []).map(item => ({
        optionKey: item.optionKey,
        content: item.content,
        sortOrder: item.sortOrder,
      })),
    };
  }

  /** Email chỉ dành cho quản trị; đối thủ không được thấy. */
  private async attachUsers<T extends { userId: string }>(rows: T[], admin = false) {
    const ids = [...new Set(rows.map(item => item.userId).filter(Boolean))];
    if (!ids.length) return rows.map(item => ({ ...item, user: null }));
    const users = await this.userRepo.find({
      where: { id: In(ids) },
      relations: { profile: true },
    });
    const map = new Map(users.map(item => [item.id, item]));
    const people = await this.people.map(ids);
    return rows.map(item => {
      const user = map.get(item.userId);
      return {
        ...item,
        user: user
          ? {
              id: user.id,
              email: admin ? user.email : undefined,
              username: admin || !user.username?.includes('@') ? user.username : undefined,
              fullName: user.profile?.fullName,
              displayName: people.get(user.id)?.name,
              avatarUrl: user.profile?.avatarUrl,
            }
          : null,
      };
    });
  }

  private async getOrCreateRating(userId: string, examStructureId: string) {
    let rating = await this.arenaRatingRepo.findOne({ where: { userId, examStructureId } });
    if (!rating) {
      rating = await this.arenaRatingRepo.save(
        this.arenaRatingRepo.create({
          id: uuidv4(),
          userId,
          examStructureId,
          eloRating: 1000,
          peakElo: 1000,
          matchesPlayed: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          createdBy: userId,
        }),
      );
    }
    return rating;
  }

  async getMyRating(examStructureId: string, user: UserDto) {
    const structureId = this.resolveExamStructureId(examStructureId);
    const rating = await this.getOrCreateRating(user.id, structureId);
    return { data: transformKeys(rating) };
  }

  async paginationMatches(body: PaginationDto<FilterArenaDto>) {
    const { skip = 0, take = 20, where = {} as FilterArenaDto } = body;
    const whereCon: FindOptionsWhere<ArenaMatchEntity> = { isDeleted: false };
    if (where.status) whereCon.status = where.status;
    const examStructureId = where.examStructureId || where.examSkillId;
    if (examStructureId) whereCon.examStructureId = examStructureId;
    if (where.matchMode) whereCon.matchMode = where.matchMode;
    if (where.examTypeId) whereCon.examStructure = { examTypeId: where.examTypeId };
    const [data, total] = await this.arenaMatchRepo.findAndCount({
      where: whereCon,
      skip,
      take: take || 20,
      order: { createdAt: 'DESC' },
      relations: { examStructure: true, participants: true },
    });
    const withUsers = await Promise.all(
      data.map(async item => ({
        ...item,
        participants: await this.attachUsers(item.participants || [], true),
      })),
    );
    return { data: transformKeys(withUsers), total };
  }

  async adminFindMatch(id: string, user: UserDto) {
    const result = await this.findMatch(id, user, true);
    await this.writeLog(
      user,
      enumData.ACTION_LOG.VIEW.code,
      'ArenaMatchEntity',
      id,
      'Xem trận Arena',
    );
    return result;
  }

  async queue(dto: QueueArenaDto, user: UserDto) {
    const examStructureId = this.resolveExamStructureId(dto);
    const { QUICKPLAY, RANKED } = enumData.ARENA_MATCH_MODE;
    const matchMode = dto.matchMode === QUICKPLAY.code ? QUICKPLAY.code : RANKED.code;
    const { WAITING, CANCELLED } = enumData.ARENA_QUEUE_STATUS;
    if (!(await this.pickQuestions(examStructureId, 1)).length) {
      throw new BusinessException('Kỹ năng này chưa có câu hỏi để thi đấu');
    }
    await this.getOrCreateRating(user.id, examStructureId);
    await this.arenaQueueTicketRepo.update(
      { userId: user.id, status: WAITING.code },
      { status: CANCELLED.code },
    );
    const ticket = await this.arenaQueueTicketRepo.save(
      this.arenaQueueTicketRepo.create({
        id: uuidv4(),
        userId: user.id,
        examStructureId,
        matchMode,
        status: WAITING.code,
        enqueuedAt: new Date(),
        expiresAt: new Date(Date.now() + QUEUE_TTL_MS),
        createdBy: user.id,
      }),
    );
    return { data: transformKeys(await this.pair(ticket, dto.taxonomyId)) };
  }

  /** Ghép với người có Elo gần nhất trong khoảng chấp nhận của người chờ lâu hơn. */
  @DefTransaction()
  async pair(ticket: ArenaQueueTicketEntity, taxonomyId?: string) {
    const { WAITING, MATCHED } = enumData.ARENA_QUEUE_STATUS;
    const { examStructureId, matchMode } = ticket;
    // Mỗi hàng đợi ghép lần lượt, nên không ai bị ghép vào hai trận.
    await this.arenaQueueTicketRepo.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
      `arena:${examStructureId}:${matchMode}`,
    ]);
    const mine = await this.arenaQueueTicketRepo.findOneBy({ id: ticket.id });
    if (mine.status !== WAITING.code || mine.expiresAt < new Date()) return mine;
    const rating = await this.getOrCreateRating(mine.userId, examStructureId);
    const [nearest]: { id: string; gap: number; enqueuedAt: Date }[] =
      await this.arenaQueueTicketRepo.query(
        `SELECT t.id, t."enqueuedAt", abs(COALESCE(r."eloRating", 1000) - $4)::int AS gap
         FROM arena_queue_tickets t
         LEFT JOIN arena_ratings r ON r."userId" = t."userId" AND r."examStructureId" = t."examStructureId" AND r."isDeleted" = false
         WHERE t."examStructureId" = $1 AND t."matchMode" = $2 AND t."userId" <> $3
           AND t.status = 'WAITING' AND t."expiresAt" > now() AND t."isDeleted" = false
         ORDER BY gap, t."enqueuedAt" LIMIT 1`,
        [examStructureId, matchMode, mine.userId, rating.eloRating],
      );
    if (!nearest) return mine;
    const since = Math.min(+new Date(nearest.enqueuedAt), +mine.enqueuedAt);
    if (nearest.gap > eloWindow(Date.now() - since)) return mine;

    const other = await this.arenaQueueTicketRepo.findOneBy({ id: nearest.id });
    const match = await this.createMatch(
      examStructureId,
      matchMode,
      [{ userId: other.userId }, { userId: mine.userId }],
      5,
      taxonomyId,
    );
    for (const row of [other, mine]) {
      row.status = MATCHED.code;
      row.matchedMatchId = match.id;
    }
    await this.arenaQueueTicketRepo.save([other, mine]);
    return mine;
  }

  async cancelQueue(id: string, user: UserDto) {
    const { WAITING, CANCELLED } = enumData.ARENA_QUEUE_STATUS;
    await this.arenaQueueTicketRepo.update(
      { id, userId: user.id, status: WAITING.code },
      { status: CANCELLED.code },
    );
    // Có thể vừa được ghép trước khi bấm hủy: trả trạng thái thật để giao diện vào trận.
    return this.getQueueTicket(id, user);
  }

  async getQueueTicket(id: string, user: UserDto) {
    let ticket = await this.arenaQueueTicketRepo.findOne({
      where: { id, userId: user.id, isDeleted: false },
    });
    if (!ticket)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.arena_queue'));
    if (
      ticket.status === enumData.ARENA_QUEUE_STATUS.WAITING.code &&
      ticket.expiresAt < new Date()
    ) {
      ticket.status = enumData.ARENA_QUEUE_STATUS.EXPIRED.code;
      await this.arenaQueueTicketRepo.save(ticket);
    }
    if (ticket.status === enumData.ARENA_QUEUE_STATUS.WAITING.code)
      ticket = await this.pair(ticket);
    let matchedMatch = null;
    if (ticket.matchedMatchId) {
      matchedMatch = await this.arenaMatchRepo.findOne({ where: { id: ticket.matchedMatchId } });
    }
    return { data: transformKeys({ ...ticket, matchedMatch }) };
  }

  async practiceMatch(dto: PracticeMatchDto, user: UserDto) {
    const examStructureId = this.resolveExamStructureId(dto);
    const botId = await this.botUserId();
    const players = [{ userId: user.id }, { userId: botId, isBot: true }];
    const match = await this.createMatch(
      examStructureId,
      enumData.ARENA_MATCH_MODE.QUICKPLAY.code,
      players,
      dto.questionCount || 5,
      dto.taxonomyId,
    );
    await this.answerAsBot(match.id, botId, BOT_LEVELS[dto.difficulty] || BOT_LEVELS.MEDIUM);
    return this.findMatch(match.id, user);
  }

  /** Tài khoản đối thủ máy: không có mật khẩu nên không ai đăng nhập được. */
  private async botUserId(): Promise<string> {
    const find = () => this.userRepo.findOne({ where: { email: BOT_EMAIL }, select: { id: true } });
    const existing = await find();
    if (existing) return existing.id;
    const { manager } = this.userRepo;
    await manager.query(
      `WITH bot AS (
         INSERT INTO users (email, username, "emailVerifiedAt", "createdBy") VALUES ($1, 'lingobot', now(), 'system')
         ON CONFLICT DO NOTHING RETURNING id
       )
       INSERT INTO user_profiles ("userId", "displayName", "fullName", "createdBy")
       SELECT id, 'LingoBot', 'LingoBot', 'system' FROM bot`,
      [BOT_EMAIL],
    );
    return (await find()).id;
  }

  async createMatch(
    examStructureId: string,
    matchMode: string,
    players: Array<{ userId: string; isBot?: boolean }>,
    questionCount: number,
    taxonomyId?: string,
  ) {
    const questions = await this.pickQuestions(examStructureId, questionCount);
    if (!questions.length)
      throw new BusinessException(this.i18n.commonTranslate('entity_not_found.question'));
    const match = await this.arenaMatchRepo.save(
      this.arenaMatchRepo.create({
        id: uuidv4(),
        examStructureId,
        taxonomyId,
        matchMode,
        maxPlayers: players.length,
        questionCount: questions.length,
        durationSeconds: Math.max(questions.length * 30, 300),
        status: enumData.ARENA_MATCH_STATUS.IN_PROGRESS.code,
        startedAt: new Date(),
        matchConfigJson: { source: 'arena_service' },
      }),
    );
    for (const player of players) {
      const rating = await this.getOrCreateRating(player.userId, examStructureId);
      await this.arenaMatchParticipantRepo.save(
        this.arenaMatchParticipantRepo.create({
          id: uuidv4(),
          arenaMatchId: match.id,
          userId: player.userId,
          isBot: Boolean(player.isBot),
          correctCount: 0,
          totalAnswered: 0,
          score: 0,
          eloBefore: rating.eloRating,
          eloChange: 0,
          joinedAt: new Date(),
          createdBy: player.userId,
        }),
      );
    }
    await this.arenaMatchQuestionRepo.save(
      questions.map((question, index) =>
        this.arenaMatchQuestionRepo.create({
          id: uuidv4(),
          arenaMatchId: match.id,
          questionId: question.id,
          questionSnapshotJson: this.snapshotQuestion(question),
          sortOrder: index + 1,
          timeLimitSeconds: 30,
        }),
      ),
    );
    return match;
  }

  /** Bốc ngẫu nhiên câu chấm tự động được của kỹ năng, gồm cả câu gắn vào từng phần của kỹ năng. */
  private async pickQuestions(examStructureId: string, take: number) {
    const picked: { id: string }[] = await this.questionRepo.query(
      `SELECT q.id FROM questions q JOIN exam_structures x ON x.id = q."examStructureId"
       WHERE (x.id = $1 OR x."parentId" = $1) AND q."isDeleted" = false AND q."questionType" = ANY($2)
       ORDER BY random() LIMIT $3`,
      [examStructureId, AUTO_GRADE_TYPES, take],
    );
    return this.questionRepo.find({
      where: { id: In(picked.map(row => row.id)) },
      relations: { options: true },
    });
  }

  async findMatch(id: string, user: UserDto, admin = false) {
    if (!admin) {
      await this.getParticipant(id, user.id);
      await this.settle(id);
    }
    const match = await this.arenaMatchRepo.findOne({
      where: { id, isDeleted: false },
      relations: { participants: true, questions: true, examStructure: true },
    });
    if (!match) {
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.arena_match'));
    }
    const isOpen = match.status === enumData.ARENA_MATCH_STATUS.IN_PROGRESS.code;
    const publicOnly = !admin && match.status !== enumData.ARENA_MATCH_STATUS.FINISHED.code;
    const players = match.participants || [];
    const answers = match.questions?.length
      ? await this.arenaMatchAnswerRepo.findBy({
          arenaMatchQuestionId: In(match.questions.map(item => item.id)),
          isDeleted: false,
        })
      : [];
    const answersOf = (questionId: string) =>
      answers.filter(row => row.arenaMatchQuestionId === questionId);
    // Trong trận chỉ lộ câu mà mọi người đã trả lời, để không ai chép được đáp án của đối thủ.
    const isRevealed = (questionId: string) =>
      admin || !isOpen || answersOf(questionId).length >= players.length;
    const matchQuestions = (match.questions || [])
      .slice()
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .map(item => {
        const snapshot = (item.questionSnapshotJson || {}) as QuestionSnapshot;
        const { questionSnapshotJson: _snapshot, ...rest } = item;
        return {
          ...(admin ? item : rest),
          question: this.publicSnapshot(snapshot, publicOnly),
          answers: isRevealed(item.id)
            ? answersOf(item.id).map(row => ({
                userId: row.userId,
                optionKey: (row.answerJson?.optionKey as string) || null,
                isCorrect: row.isCorrect,
                timeTakenMs: row.timeTakenMs,
                points: row.pointsAwarded,
              }))
            : [],
        };
      });
    const participants = (await this.attachUsers(players, admin)).map(row => {
      if (admin || !isOpen || row.userId === user.id) return row;
      const seen = answers.filter(
        item => item.userId === row.userId && isRevealed(item.arenaMatchQuestionId),
      );
      return {
        ...row,
        score: seen.reduce((sum, item) => sum + item.pointsAwarded, 0),
        correctCount: seen.filter(item => item.isCorrect).length,
        totalAnswered: seen.length,
      };
    });
    const payload = {
      ...match,
      questions: matchQuestions,
      matchQuestions,
      participants,
    };
    return { data: transformKeys(payload) };
  }

  async submitAnswer(matchId: string, dto: SubmitArenaAnswerDto, user: UserDto) {
    const participant = await this.getParticipant(matchId, user.id);
    const matchQuestion = await this.arenaMatchQuestionRepo.findOne({
      where: { id: dto.arenaMatchQuestionId, arenaMatchId: matchId, isDeleted: false },
      relations: { arenaMatch: true },
    });
    if (!matchQuestion)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.arena_match'));
    const snapshot = (matchQuestion.questionSnapshotJson || {}) as QuestionSnapshot;
    const result = gradeAnswer({
      typeCode: snapshot.questionType,
      options: snapshot.options || [],
      correctAnswerJson: snapshot.correctAnswerJson,
      answerJson: dto.answerJson,
    });
    const { arenaMatch: match } = matchQuestion;
    const key = { userId: user.id, arenaMatchQuestionId: matchQuestion.id };
    const existing = await this.arenaMatchAnswerRepo.findOneBy(key);
    if (existing) return { data: transformKeys({ ...existing, grading: result }) };
    if (match.status !== enumData.ARENA_MATCH_STATUS.IN_PROGRESS.code || this.isTimeOver(match)) {
      throw new BusinessException('Trận đấu đã kết thúc');
    }
    // Mỗi câu chỉ trả lời một lần; gửi trùng thì giữ câu đầu.
    await this.arenaMatchAnswerRepo
      .createQueryBuilder()
      .insert()
      .values({
        ...key,
        answerJson: (dto.answerJson || {}) as any,
        isCorrect: result.isCorrect,
        timeTakenMs: dto.timeTakenMs || 0,
        pointsAwarded: answerPoints(
          result.isCorrect,
          dto.timeTakenMs,
          matchQuestion.timeLimitSeconds,
        ),
        createdBy: user.id,
      })
      .orIgnore()
      .execute();
    const answer = await this.arenaMatchAnswerRepo.findOneBy(key);
    await this.recountParticipant(participant);
    await this.settle(matchId);
    return { data: transformKeys({ ...answer, grading: result }) };
  }

  /** Trận chỉ đóng khi mọi người đã trả lời hết hoặc hết giờ; chưa đóng thì trả trận đang diễn ra. */
  async finishMatch(matchId: string, user: UserDto) {
    return this.findMatch(matchId, user);
  }

  private isTimeOver(match: ArenaMatchEntity) {
    const startedAt = +(match.startedAt || match.createdAt);
    return Date.now() > startedAt + match.durationSeconds * 1000;
  }

  private async settle(matchId: string) {
    const { IN_PROGRESS } = enumData.ARENA_MATCH_STATUS;
    const match = await this.arenaMatchRepo.findOne({
      where: { id: matchId, status: IN_PROGRESS.code, isDeleted: false },
      relations: { participants: true },
    });
    if (!match) return;
    const isDone = match.participants.every(item => item.totalAnswered >= match.questionCount);
    if (isDone || this.isTimeOver(match)) await this.closeMatch(match);
  }

  @DefTransaction()
  async closeMatch(match: ArenaMatchEntity) {
    const { IN_PROGRESS, FINISHED } = enumData.ARENA_MATCH_STATUS;
    // Đổi trạng thái có điều kiện: hai người cùng xong một lúc cũng chỉ tính Elo một lần.
    const changed = await this.arenaMatchRepo.update(
      { id: match.id, status: IN_PROGRESS.code },
      { status: FINISHED.code, finishedAt: new Date() },
    );
    if (!changed.affected) return;
    const participants = await this.arenaMatchParticipantRepo.find({
      where: { arenaMatchId: match.id, isDeleted: false },
      order: { userId: 'ASC' },
    });
    for (const participant of participants) await this.recountParticipant(participant);
    await this.applyResults(match, participants);
    for (const { userId, isBot, totalAnswered } of participants) {
      if (isBot || !totalAnswered) continue;
      await this.gamificationService.awardPoints(
        userId,
        15,
        enumData.POINT_REASON.ARENA_WIN.code,
        'arena_match',
        match.id,
        'Hoàn thành trận Arena',
      );
    }
    await this.actionLogService.create({
      entityId: match.id,
      entityType: 'ArenaMatchEntity',
      actionType: enumData.ACTION_LOG.UPDATE.code,
      createdBy: 'system',
      actorCode: 'system',
      actorName: 'Hệ thống',
      description: 'Kết thúc trận Arena',
      dataBefore: '{}',
      dataAfter: '{}',
    });
  }

  private async getParticipant(matchId: string, userId: string) {
    const participant = await this.arenaMatchParticipantRepo.findOne({
      where: { arenaMatchId: matchId, userId, isDeleted: false },
    });
    if (!participant)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.arena_match'));
    return participant;
  }

  private async recountParticipant(participant: ArenaMatchParticipantEntity) {
    const matchQuestions = await this.arenaMatchQuestionRepo.find({
      where: { arenaMatchId: participant.arenaMatchId, isDeleted: false },
    });
    const questionIds = matchQuestions.map(item => item.id);
    const answers = questionIds.length
      ? await this.arenaMatchAnswerRepo.find({
          where: { userId: participant.userId, arenaMatchQuestionId: In(questionIds) },
        })
      : [];
    participant.totalAnswered = answers.length;
    participant.correctCount = answers.filter(item => item.isCorrect).length;
    participant.score = answers.reduce((sum, item) => sum + (item.pointsAwarded || 0), 0);
    await this.arenaMatchParticipantRepo.save(participant);
  }

  /** Hủy một trận gian lận hoặc lỗi. Trận đã kết thúc thì trả lại Elo và số trận cho mọi người. */
  @DefTransaction()
  async voidMatch(id: string, reason: string, user: UserDto) {
    if (!reason?.trim()) throw new BusinessException('Cần ghi lý do hủy trận');
    const match = await this.arenaMatchRepo.findOne({ where: { id, isDeleted: false } });
    if (!match) {
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.arena_match'));
    }
    const { FINISHED, CANCELLED } = enumData.ARENA_MATCH_STATUS;
    // Đổi trạng thái có điều kiện: hai người bấm cùng lúc cũng chỉ hoàn Elo một lần.
    const changed = await this.arenaMatchRepo.update(
      { id, status: Not(CANCELLED.code) },
      {
        status: CANCELLED.code,
        finishedAt: match.finishedAt || new Date(),
        matchConfigJson: {
          ...(match.matchConfigJson || {}),
          voidReason: reason.trim(),
          voidedAt: new Date().toISOString(),
        } as any,
        updatedBy: user.id,
      },
    );
    if (!changed.affected) throw new BusinessException('Trận này đã bị hủy');
    if (match.status === FINISHED.code) await this.refundElo(match);
    await this.writeLog(
      user,
      enumData.ACTION_LOG.UPDATE.code,
      'ArenaMatchEntity',
      id,
      `Hủy trận Arena: ${reason.trim()}`,
    );
    return (await this.findMatch(id, user, true)).data;
  }

  private async refundElo(match: ArenaMatchEntity) {
    const { WIN, LOSS, DRAW } = enumData.ARENA_PARTICIPANT_RESULT;
    const participants = await this.arenaMatchParticipantRepo.find({
      where: { arenaMatchId: match.id, isDeleted: false },
    });
    // Trận chơi nhanh của bản cũ vẫn đổi Elo, nên xét cả thay đổi đã ghi.
    const isCounted =
      participants.some(item => item.eloChange !== 0) ||
      (this.isRated(match) && participants.some(item => item.totalAnswered > 0));
    for (const participant of participants) {
      if (!isCounted) break;
      const rating = await this.getOrCreateRating(participant.userId, match.examStructureId);
      const took = (code: string) => (participant.result === code ? 1 : 0);
      rating.eloRating -= participant.eloChange;
      rating.matchesPlayed = Math.max(0, rating.matchesPlayed - 1);
      rating.wins = Math.max(0, rating.wins - took(WIN.code));
      rating.losses = Math.max(0, rating.losses - took(LOSS.code));
      rating.draws = Math.max(0, rating.draws - took(DRAW.code));
      await this.arenaRatingRepo.save(rating);
      participant.eloChange = 0;
      participant.result = null;
      await this.arenaMatchParticipantRepo.save(participant);
    }
  }

  /** Chỉ trận xếp hạng đổi Elo và số trận thắng thua. */
  private isRated(match: ArenaMatchEntity) {
    const { RANKED, TOURNAMENT } = enumData.ARENA_MATCH_MODE;
    return ([RANKED.code, TOURNAMENT.code] as string[]).includes(match.matchMode);
  }

  private async applyResults(match: ArenaMatchEntity, participants: ArenaMatchParticipantEntity[]) {
    const isRated = this.isRated(match);
    const ratings = new Map<string, ArenaRatingEntity>();
    for (const { userId } of participants) {
      ratings.set(userId, await this.getOrCreateRating(userId, match.examStructureId));
    }
    // Không ai trả lời câu nào thì coi như trận không diễn ra.
    const isPlayed = participants.some(item => item.totalAnswered > 0);
    const outcomes = settleOutcomes(
      participants.map(({ userId, score }) => ({
        userId,
        score,
        elo: ratings.get(userId).eloRating,
      })),
      isRated && isPlayed,
    );
    for (const { userId, result, eloChange } of outcomes) {
      const participant = participants.find(item => item.userId === userId);
      const rating = ratings.get(userId);
      Object.assign(participant, { result, eloChange, eloBefore: rating.eloRating });
      await this.arenaMatchParticipantRepo.save(participant);
      if (!isRated || !isPlayed) continue;
      rating.eloRating += eloChange;
      rating.peakElo = Math.max(rating.peakElo || 1000, rating.eloRating);
      rating.matchesPlayed += 1;
      rating.wins += result === 'WIN' ? 1 : 0;
      rating.draws += result === 'DRAW' ? 1 : 0;
      rating.losses += result === 'LOSS' ? 1 : 0;
      await this.arenaRatingRepo.save(rating);
    }
  }

  private async answerAsBot(
    matchId: string,
    botUserId: string,
    level: (typeof BOT_LEVELS)[BotLevel],
  ) {
    const participant = await this.getParticipant(matchId, botUserId);
    const matchQuestions = await this.arenaMatchQuestionRepo.find({
      where: { arenaMatchId: matchId, isDeleted: false },
    });
    const answers = matchQuestions.map(matchQuestion => {
      const snapshot = (matchQuestion.questionSnapshotJson || {}) as QuestionSnapshot;
      const options = snapshot.options || [];
      const right = deriveCorrectAnswer(snapshot.questionType, options, snapshot.correctAnswerJson);
      const wrong = options.filter(item => !item.isCorrect);
      const answerJson: Record<string, unknown> =
        Math.random() < level.accuracy
          ? right
          : { optionKey: wrong[Math.floor(Math.random() * wrong.length)]?.optionKey };
      const timeTakenMs = Math.round(level.minMs + Math.random() * (level.maxMs - level.minMs));
      const result = gradeAnswer({
        typeCode: snapshot.questionType,
        options,
        correctAnswerJson: snapshot.correctAnswerJson,
        answerJson,
      });
      return this.arenaMatchAnswerRepo.create({
        id: uuidv4(),
        userId: botUserId,
        arenaMatchQuestionId: matchQuestion.id,
        answerJson,
        isCorrect: result.isCorrect,
        timeTakenMs,
        pointsAwarded: answerPoints(result.isCorrect, timeTakenMs, matchQuestion.timeLimitSeconds),
        createdBy: botUserId,
      });
    });
    await this.arenaMatchAnswerRepo.save(answers);
    await this.recountParticipant(participant);
  }

  @DefTransaction()
  async createChallenge(dto: CreateArenaChallengeDto, user: UserDto) {
    if (dto.opponentUserId === user.id)
      throw new BusinessException('Không thể thách đấu chính mình');
    const examStructureId = this.resolveExamStructureId(dto);
    const opponent = await this.userRepo.findOne({
      where: { id: dto.opponentUserId, isDeleted: false },
    });
    if (!opponent || opponent.email === BOT_EMAIL)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.user'));
    const waiting = await this.arenaChallengeRepo.findOneBy({
      challengerUserId: user.id,
      opponentUserId: dto.opponentUserId,
      status: enumData.ARENA_CHALLENGE_STATUS.PENDING.code,
      expiresAt: MoreThan(new Date()),
      isDeleted: false,
    });
    if (waiting) return { message: 'Bạn đã gửi lời thách đấu', data: transformKeys(waiting) };
    const item = await this.arenaChallengeRepo.save(
      this.arenaChallengeRepo.create({
        id: uuidv4(),
        challengerUserId: user.id,
        opponentUserId: dto.opponentUserId,
        examStructureId,
        status: enumData.ARENA_CHALLENGE_STATUS.PENDING.code,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        message: dto.message,
        createdBy: user.id,
      }),
    );
    await this.writeLog(
      user,
      enumData.ACTION_LOG.CREATE.code,
      'ArenaChallengeEntity',
      item.id,
      'Gửi lời thách đấu',
    );
    const { name } = await this.people.one(user.id);
    await this.platform.notify(
      dto.opponentUserId,
      'arena_challenge',
      `${name} thách đấu bạn`,
      dto.message || 'Vào đấu trường để nhận lời',
      '/arena',
    );
    return { message: this.i18n.commonTranslate('save_success'), data: transformKeys(item) };
  }

  async paginationMyMatches(body: PaginationDto<FilterArenaDto>, user: UserDto) {
    const parts = await this.arenaMatchParticipantRepo.find({
      where: { userId: user.id, isDeleted: false },
    });
    const matchIds = parts.map(item => item.arenaMatchId);
    if (!matchIds.length) return { data: [], total: 0 };
    const { skip = 0, take = 20, where = {} as FilterArenaDto } = body || {};
    const whereCon: FindOptionsWhere<ArenaMatchEntity> = { id: In(matchIds), isDeleted: false };
    if (where.status) whereCon.status = where.status;
    const examStructureId = where.examStructureId || where.examSkillId;
    if (examStructureId) whereCon.examStructureId = examStructureId;
    const [data, total] = await this.arenaMatchRepo.findAndCount({
      where: whereCon,
      skip,
      take: take || 20,
      order: { createdAt: 'DESC' },
      relations: { examStructure: true, participants: true },
    });
    const withUsers = await Promise.all(
      data.map(async item => ({
        ...item,
        participants: await this.attachUsers(item.participants || []),
      })),
    );
    return { data: transformKeys(withUsers), total };
  }
}
