import { Injectable, NotFoundException } from '@nestjs/common';
import { FindOptionsWhere, In, IsNull } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import SecurityHelper from '~/common/core/helpers/security.helper';
import { enumData } from '~/common/enums/base.enum';
import {
  createdEntityId,
  excelExportTake,
  optionalNumber,
  optionalText,
  parseJsonValue,
  requireText,
  runBulkImport,
  splitCodes,
  transformKeys,
} from '~/common/helpers';
import {
  chatCompletion,
  isLlmConfigured,
  LlmMessage,
  parseJsonLoose,
} from '~/common/helpers/llm.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { ExcelImportBatchDto, PaginationDto, UserDto } from '~/dto';
import { AiTutorPersonaEntity, ConversationEntity } from '~/entities';
import {
  AiTutorPersonaRepo,
  ConversationMessageRepo,
  ConversationParticipantRepo,
  ConversationRepo,
} from '~/repositories';
import { UnaccentILike } from '~/typeorm/custom-operator';
import { ActionLogService } from '../action-log/action-log.service';
import { AiService } from '../ai/service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { toPinyin } from '../lexicon/service';
import { AiUsageService, PlatformService, QuotaService } from '../platform/service';
import {
  CreateAiTutorPersonaDto,
  CreateConversationMessageDto,
  CreateSpeakingRoomDto,
  FilterAiTutorPersonaDto,
  FilterConversationDto,
  JoinSpeakingRoomDto,
  StartAiSessionDto,
  UpdateAiTutorPersonaDto,
} from './dto';

const isChinese = (persona: AiTutorPersonaEntity) =>
  String(persona.voiceLang || '')
    .toLowerCase()
    .startsWith('zh');
import { PeopleService } from '../engagement/service';

@Injectable()
export class ConversationService {
  constructor(
    private readonly personaRepo: AiTutorPersonaRepo,
    private readonly conversationRepo: ConversationRepo,
    private readonly participantRepo: ConversationParticipantRepo,
    private readonly messageRepo: ConversationMessageRepo,
    private readonly i18n: I18nCustomService,
    private readonly actionLogService: ActionLogService,
    private readonly platform: PlatformService,
    private readonly quota: QuotaService,
    private readonly ai: AiService,
    private readonly aiUsage: AiUsageService,
    private readonly people: PeopleService,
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

  async paginationPersonas(body: PaginationDto<FilterAiTutorPersonaDto>) {
    const { skip = 0, take = 20, where = {} as FilterAiTutorPersonaDto } = body;
    const whereCon: FindOptionsWhere<AiTutorPersonaEntity> = {
      isDeleted: where.isDeleted ?? false,
    };
    if (where.keyword) whereCon.name = UnaccentILike(`%${where.keyword}%`);
    const [data, total] = await this.personaRepo.findAndCount({
      where: whereCon,
      skip,
      take: take || 20,
      order: { createdAt: 'DESC' },
    });
    return { data: transformKeys(data), total };
  }

  async selectBoxPersonas() {
    const rows = await this.personaRepo.find({
      where: { isDeleted: false },
      order: { name: 'ASC' },
    });
    return rows.map(item => ({
      id: item.id,
      value: item.id,
      name: item.name,
      label: `${item.name} · ${item.title}`,
    }));
  }

  async findPersona(id: string) {
    const item = await this.personaRepo.findOne({ where: { id } });
    if (!item)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.ai_tutor_persona'));
    return { message: this.i18n.commonTranslate('find_success'), data: transformKeys(item) };
  }

  async listActivePersonas() {
    const data = await this.personaRepo.find({
      where: { isDeleted: false },
      order: { name: 'ASC' },
    });
    return { data: transformKeys(data), total: data.length };
  }

  @DefTransaction()
  async createPersona(dto: CreateAiTutorPersonaDto, user: UserDto) {
    const exist = await this.personaRepo.findOne({ where: { code: dto.code } });
    if (exist) throw new BusinessException(this.i18n.commonTranslate('code_existing'));
    const item = await this.personaRepo.save(
      this.personaRepo.create({
        id: uuidv4(),
        code: dto.code.trim(),
        name: dto.name.trim(),
        title: dto.title.trim(),
        gender: dto.gender,
        accent: dto.accent,
        accentLabel: dto.accentLabel,
        avatarUrl: dto.avatarUrl,
        coverImageUrl: dto.coverImageUrl,
        roleDescription: dto.roleDescription,
        personality: dto.personality,
        tagline: dto.tagline,
        topicsJson: dto.topicsJson,
        speechRate: dto.speechRate ?? 1,
        speechPitch: dto.speechPitch ?? 1,
        voiceLang: dto.voiceLang || 'en-US',
        animeId: dto.animeId,
        welcomeMessage: dto.welcomeMessage,
        welcomeMessageVi: dto.welcomeMessageVi,
        samplePromptsJson: dto.samplePromptsJson,
        createdBy: user.id,
      }),
    );
    await this.writeLog(
      user,
      enumData.ACTION_LOG.CREATE.code,
      'AiTutorPersonaEntity',
      item.id,
      `Tạo nhân vật AI: ${item.code}`,
    );
    return this.findPersona(item.id);
  }

  @DefTransaction()
  async updatePersona(id: string, dto: UpdateAiTutorPersonaDto, user: UserDto) {
    const item = await this.personaRepo.findOne({ where: { id } });
    if (!item)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.ai_tutor_persona'));
    if (dto.code && dto.code !== item.code) {
      const exist = await this.personaRepo.findOne({ where: { code: dto.code } });
      if (exist && exist.id !== id)
        throw new BusinessException(this.i18n.commonTranslate('code_existing'));
    }
    Object.assign(item, {
      code: dto.code.trim(),
      name: dto.name.trim(),
      title: dto.title.trim(),
      gender: dto.gender,
      accent: dto.accent,
      accentLabel: dto.accentLabel,
      avatarUrl: dto.avatarUrl,
      coverImageUrl: dto.coverImageUrl,
      roleDescription: dto.roleDescription,
      personality: dto.personality,
      tagline: dto.tagline,
      topicsJson: dto.topicsJson,
      speechRate: dto.speechRate ?? item.speechRate,
      speechPitch: dto.speechPitch ?? item.speechPitch,
      voiceLang: dto.voiceLang || item.voiceLang,
      animeId: dto.animeId,
      welcomeMessage: dto.welcomeMessage,
      welcomeMessageVi: dto.welcomeMessageVi,
      samplePromptsJson: dto.samplePromptsJson,
      updatedBy: user.id,
    });
    await this.personaRepo.save(item);
    await this.writeLog(
      user,
      enumData.ACTION_LOG.UPDATE.code,
      'AiTutorPersonaEntity',
      id,
      `Cập nhật nhân vật AI: ${item.code}`,
    );
    return this.findPersona(id);
  }

  @DefTransaction()
  async deactivatePersona(id: string, user: UserDto) {
    const item = await this.personaRepo.findOne({ where: { id, isDeleted: false } });
    if (!item)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.ai_tutor_persona'));
    item.isDeleted = true;
    item.deletedAt = new Date();
    item.updatedBy = user.id;
    await this.personaRepo.save(item);
    await this.writeLog(
      user,
      enumData.ACTION_LOG.DEACTIVATE.code,
      'AiTutorPersonaEntity',
      id,
      `Ngưng nhân vật AI: ${item.code}`,
    );
    return { message: this.i18n.commonTranslate('remove_success'), data: { id } };
  }

  @DefTransaction()
  async activatePersona(id: string, user: UserDto) {
    const item = await this.personaRepo.findOne({ where: { id } });
    if (!item)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.ai_tutor_persona'));
    item.isDeleted = false;
    item.deletedAt = null;
    item.updatedBy = user.id;
    await this.personaRepo.save(item);
    await this.writeLog(
      user,
      enumData.ACTION_LOG.ACTIVATE.code,
      'AiTutorPersonaEntity',
      id,
      `Kích hoạt nhân vật AI: ${item.code}`,
    );
    return this.findPersona(id);
  }

  async paginationSpeakingRooms(body: PaginationDto<FilterConversationDto>, user: UserDto) {
    const { skip = 0, take = 20, where = {} as FilterConversationDto } = body;
    const memberships = await this.participantRepo.find({
      where: { userId: user.id, isDeleted: false },
    });
    const memberIds = memberships.map(item => item.conversationId);
    const qb = this.conversationRepo
      .createQueryBuilder('conversation')
      .leftJoinAndSelect('conversation.participants', 'participants')
      .where('conversation.isDeleted = :isDeleted', { isDeleted: where.isDeleted ?? false })
      .andWhere('conversation.conversationType = :type', {
        type: enumData.CONVERSATION_TYPE.SPEAKING_ROOM.code,
      });
    if (where.status) qb.andWhere('conversation.status = :status', { status: where.status });
    else
      qb.andWhere('conversation.status = :status', {
        status: enumData.CONVERSATION_STATUS.OPEN.code,
      });
    if (where.keyword)
      qb.andWhere('conversation.title ILIKE :keyword', { keyword: `%${where.keyword}%` });
    if (where.topic) {
      qb.andWhere('conversation.topic ILIKE :topic', { topic: `%${where.topic.trim()}%` });
    }
    if (memberIds.length) {
      qb.andWhere('(conversation.isPrivate = false OR conversation.id IN (:...memberIds))', {
        memberIds,
      });
    } else {
      qb.andWhere('conversation.isPrivate = false');
    }
    qb.orderBy('conversation.lastMessageAt', 'DESC', 'NULLS LAST').addOrderBy(
      'conversation.createdAt',
      'DESC',
    );
    qb.skip(skip).take(take || 20);
    const [data, total] = await qb.getManyAndCount();
    return { data: transformKeys(await this.withPeople(data)), total };
  }

  @DefTransaction()
  async createSpeakingRoom(dto: CreateSpeakingRoomDto, user: UserDto) {
    const passwordHash =
      dto.isPrivate && dto.password ? await SecurityHelper.hash(dto.password) : undefined;
    const item = await this.conversationRepo.save(
      this.conversationRepo.create({
        id: uuidv4(),
        conversationType: enumData.CONVERSATION_TYPE.SPEAKING_ROOM.code,
        title: dto.title.trim(),
        topic: dto.topic,
        hostUserId: user.id,
        cefrLevel: dto.cefrLevel,
        maxParticipants: dto.maxParticipants ?? 8,
        isPrivate: Boolean(dto.isPrivate),
        passwordHash,
        icebreakersJson: dto.icebreakersJson,
        status: enumData.CONVERSATION_STATUS.OPEN.code,
        messageCount: 0,
        createdBy: user.id,
      }),
    );
    await this.participantRepo.save(
      this.participantRepo.create({
        id: uuidv4(),
        conversationId: item.id,
        userId: user.id,
        role: enumData.CONVERSATION_PARTICIPANT_ROLE.HOST.code,
        joinedAt: new Date(),
        createdBy: user.id,
      }),
    );
    await this.writeLog(
      user,
      enumData.ACTION_LOG.CREATE.code,
      'ConversationEntity',
      item.id,
      `Tạo phòng luyện nói: ${item.title}`,
    );
    return this.findConversation(item.id, user);
  }

  @DefTransaction()
  async joinSpeakingRoom(id: string, dto: JoinSpeakingRoomDto, user: UserDto) {
    const item = await this.conversationRepo.findOne({
      where: {
        id,
        conversationType: enumData.CONVERSATION_TYPE.SPEAKING_ROOM.code,
        isDeleted: false,
      },
    });
    if (!item)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.conversation'));
    if (item.status !== enumData.CONVERSATION_STATUS.OPEN.code) {
      throw new BusinessException('Phòng đã đóng');
    }
    const existing = await this.participantRepo.findOne({
      where: { conversationId: id, userId: user.id },
    });
    // Chủ phòng và người đã từng nhập đúng mật khẩu vào lại không phải nhập nữa.
    const isKnown = item.hostUserId === user.id || (existing && !existing.isDeleted);
    if (item.isPrivate && !isKnown) {
      if (!dto.password || !item.passwordHash)
        throw new BusinessException('Phòng riêng tư cần mật khẩu');
      const ok = await SecurityHelper.compare(dto.password, item.passwordHash);
      if (!ok) throw new BusinessException('Mật khẩu phòng không đúng');
    }
    if (existing && !existing.isDeleted && !existing.leftAt) return this.findConversation(id, user);
    const activeCount = await this.participantRepo.count({
      where: { conversationId: id, isDeleted: false, leftAt: IsNull() },
    });
    if (item.maxParticipants && activeCount >= item.maxParticipants) {
      throw new BusinessException('Phòng đã đủ người');
    }
    if (existing) {
      existing.isDeleted = false;
      existing.leftAt = null;
      existing.joinedAt = new Date();
      existing.updatedBy = user.id;
      await this.participantRepo.save(existing);
    } else {
      await this.participantRepo.save(
        this.participantRepo.create({
          id: uuidv4(),
          conversationId: id,
          userId: user.id,
          role: enumData.CONVERSATION_PARTICIPANT_ROLE.MEMBER.code,
          joinedAt: new Date(),
          createdBy: user.id,
        }),
      );
    }
    return this.findConversation(id, user);
  }

  @DefTransaction()
  async startAiSession(dto: StartAiSessionDto, user: UserDto) {
    const persona = await this.personaRepo.findOne({
      where: { id: dto.personaId, isDeleted: false },
    });
    if (!persona)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.ai_tutor_persona'));
    const item = await this.conversationRepo.save(
      this.conversationRepo.create({
        id: uuidv4(),
        conversationType: enumData.CONVERSATION_TYPE.AI_TUTOR.code,
        title: persona.name,
        personaId: persona.id,
        hostUserId: user.id,
        isPrivate: true,
        status: enumData.CONVERSATION_STATUS.OPEN.code,
        messageCount: 0,
        createdBy: user.id,
      }),
    );
    await this.participantRepo.save(
      this.participantRepo.create({
        id: uuidv4(),
        conversationId: item.id,
        userId: user.id,
        role: enumData.CONVERSATION_PARTICIPANT_ROLE.HOST.code,
        joinedAt: new Date(),
        createdBy: user.id,
      }),
    );
    if (persona.welcomeMessage) {
      await this.messageRepo.save(
        this.messageRepo.create({
          id: uuidv4(),
          conversationId: item.id,
          senderRole: enumData.CONVERSATION_ROLE.AI.code,
          content: persona.welcomeMessage,
          translationVi: persona.welcomeMessageVi,
          isSystem: false,
          sentAt: new Date(),
          createdBy: user.id,
        }),
      );
      item.messageCount = 1;
      item.lastMessageAt = new Date();
      await this.conversationRepo.save(item);
    }
    await this.writeLog(
      user,
      enumData.ACTION_LOG.CREATE.code,
      'ConversationEntity',
      item.id,
      `Bắt đầu hội thoại AI: ${persona.name}`,
    );
    return this.findConversation(item.id, user);
  }

  async paginationMyAiSessions(body: PaginationDto<FilterConversationDto>, user: UserDto) {
    const memberships = await this.participantRepo.find({
      where: { userId: user.id, isDeleted: false },
    });
    const ids = memberships.map(item => item.conversationId);
    if (!ids.length) return { data: [], total: 0 };
    const { skip = 0, take = 20, where = {} as FilterConversationDto } = body || {};
    const whereCon: FindOptionsWhere<ConversationEntity> = {
      id: In(ids),
      conversationType: enumData.CONVERSATION_TYPE.AI_TUTOR.code,
      isDeleted: false,
    };
    if (where.status) whereCon.status = where.status;
    if (where.personaId) whereCon.personaId = where.personaId;
    const [data, total] = await this.conversationRepo.findAndCount({
      where: whereCon,
      skip,
      take: take || 20,
      order: { lastMessageAt: 'DESC', createdAt: 'DESC' },
      relations: { persona: true },
    });
    return { data: transformKeys(data), total };
  }

  async findConversation(id: string, user: UserDto) {
    const item = await this.conversationRepo.findOne({
      where: { id, isDeleted: false },
      relations: { persona: true, participants: true, messages: true },
    });
    if (!item)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.conversation'));
    const isMember = (item.participants || []).some(
      part => part.userId === user.id && !part.isDeleted,
    );
    const isPublicRoom =
      item.conversationType === enumData.CONVERSATION_TYPE.SPEAKING_ROOM.code && !item.isPrivate;
    if (!isMember && !isPublicRoom) {
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.conversation'));
    }
    item.messages = (item.messages || [])
      .filter(message => !message.isDeleted)
      .sort((a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime());
    item.participants = (item.participants || []).filter(part => !part.isDeleted);
    const [view] = await this.withPeople([item]);
    return { message: this.i18n.commonTranslate('find_success'), data: transformKeys(view) };
  }

  /** Kèm tên hiển thị của người trong phòng; không trả email. */
  private async withPeople(rows: ConversationEntity[]) {
    const people = await this.people.map(
      rows.flatMap(row => (row.participants || []).map(part => part.userId)),
    );
    return rows.map(({ passwordHash: _passwordHash, ...row }) => ({
      ...row,
      participants: (row.participants || []).map(part => ({
        ...part,
        person: people.get(part.userId) || null,
      })),
    }));
  }

  /**
   * Gửi tin nhắn. Với hội thoại AI_TUTOR, gọi LLM để tạo câu trả lời của nhân vật AI rồi lưu lại.
   * Không bọc transaction: lời gọi AI mất vài giây, không giữ kết nối DB trong lúc chờ.
   */
  async postMessage(id: string, dto: CreateConversationMessageDto, user: UserDto) {
    const item = await this.conversationRepo.findOne({ where: { id, isDeleted: false } });
    if (!item)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.conversation'));
    if (item.status !== enumData.CONVERSATION_STATUS.OPEN.code) {
      throw new BusinessException('Hội thoại đã đóng');
    }
    const member = await this.participantRepo.findOne({
      where: { conversationId: id, userId: user.id, isDeleted: false },
    });
    if (!member)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.conversation'));
    const isAiTutor =
      item.conversationType === enumData.CONVERSATION_TYPE.AI_TUTOR.code && Boolean(item.personaId);
    if (isAiTutor) await this.useAiQuota(user.id);
    const message = await this.messageRepo.save(
      this.messageRepo.create({
        id: uuidv4(),
        conversationId: id,
        senderUserId: user.id,
        senderRole: enumData.CONVERSATION_ROLE.USER.code,
        content: dto.content,
        translationVi: dto.translationVi,
        audioUrl: dto.audioUrl,
        audioDurationSeconds: dto.audioDurationSeconds,
        feedbackJson: dto.feedbackJson,
        isSystem: false,
        sentAt: new Date(),
        createdBy: user.id,
      }),
    );
    item.messageCount = Number(item.messageCount || 0) + 1;
    item.lastMessageAt = message.sentAt;
    await this.conversationRepo.save(item);

    let aiReply = null;
    let aiError: string | undefined;
    if (isAiTutor) {
      const result = await this.generateAiReply(item, user.id);
      if (result) {
        aiReply = result;
        item.messageCount = Number(item.messageCount || 0) + 1;
        item.lastMessageAt = result.sentAt;
        await this.conversationRepo.save(item);
      } else {
        await this.quota.refund(user.id, 'aiMessages');
        aiError = isLlmConfigured()
          ? 'Trợ lý AI đang bận, bạn thử gửi lại sau ít phút nhé.'
          : 'Tính năng AI chưa được cấu hình trên máy chủ.';
      }
    }

    return {
      message: this.i18n.commonTranslate('save_success'),
      data: {
        ...transformKeys(message),
        aiReply: aiReply ? transformKeys(aiReply) : null,
        aiError,
      },
    };
  }

  /** Đang bán gói thì theo hạn mức của gói, chưa bán thì theo AI_DAILY_MESSAGE_LIMIT. */
  private async useAiQuota(userId: string) {
    if (await this.platform.isOn('billing')) await this.assertMonthlyTokenBudget();
    else await this.assertAiQuota(userId);
    await this.quota.consume(userId, 'aiMessages');
  }

  /** Giới hạn số tin nhắn gửi cho AI mỗi người mỗi ngày (AI_DAILY_MESSAGE_LIMIT, mặc định 30). */
  private async assertAiQuota(userId: string) {
    const limit = Number(process.env.AI_DAILY_MESSAGE_LIMIT || 30);
    if (!limit || limit < 0) return;
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const used = await this.messageRepo
      .createQueryBuilder('m')
      .innerJoin('m.conversation', 'c')
      .where('m.senderUserId = :userId', { userId })
      .andWhere('m.senderRole = :role', { role: enumData.CONVERSATION_ROLE.USER.code })
      .andWhere('c.conversationType = :type', { type: enumData.CONVERSATION_TYPE.AI_TUTOR.code })
      .andWhere('m.sentAt >= :start', { start: startOfDay })
      .andWhere('m.isDeleted = false')
      .getCount();
    if (used >= limit) {
      throw new BusinessException(
        `Bạn đã dùng hết ${limit} lượt trò chuyện với AI hôm nay. Hãy quay lại vào ngày mai nhé!`,
        -1,
        { code: 'QUOTA_EXCEEDED', metric: 'aiMessages', limit },
      );
    }
    await this.assertMonthlyTokenBudget();
  }

  /**
   * Trần chi phí AI toàn hệ thống theo tháng (AI_MONTHLY_TOKEN_LIMIT, 0 = không giới hạn).
   * Đếm từ số token ghi trong feedbackJson của mỗi câu trả lời AI.
   */
  private async assertMonthlyTokenBudget() {
    const limit = Number(process.env.AI_MONTHLY_TOKEN_LIMIT || 0);
    if (!limit || limit < 0) return;
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);
    const row = await this.messageRepo
      .createQueryBuilder('m')
      .select(
        `COALESCE(SUM(COALESCE((m."feedbackJson"->>'promptTokens')::int, 0) + COALESCE((m."feedbackJson"->>'completionTokens')::int, 0)), 0)`,
        'total',
      )
      .where('m.senderRole = :role', { role: enumData.CONVERSATION_ROLE.AI.code })
      .andWhere('m.sentAt >= :start', { start: startOfMonth })
      .getRawOne<{ total: string }>();
    if (Number(row?.total || 0) >= limit) {
      throw new BusinessException(
        'Trợ lý AI tạm nghỉ vì đã dùng hết hạn mức tháng này. Các tính năng học khác vẫn dùng bình thường.',
      );
    }
  }

  private buildTutorSystemPrompt(persona: AiTutorPersonaEntity, conversation: ConversationEntity) {
    const level = conversation.cefrLevel || 'B1';
    const topic = conversation.topic || conversation.title || 'everyday conversation';
    const language = isChinese(persona) ? 'Chinese (Simplified)' : 'English';
    return [
      `You are ${persona.name}, ${persona.title || `a tutor of ${language}`} on LingoArena, an app teaching ${language} to Vietnamese learners.`,
      persona.roleDescription ? `Role: ${persona.roleDescription}` : '',
      persona.personality ? `Personality: ${persona.personality}` : '',
      persona.accentLabel ? `Accent: ${persona.accentLabel}.` : '',
      `Conversation topic: ${topic}. Learner level: ${level}.`,
      'Rules:',
      '- Stay in character and keep the conversation going with one follow-up question.',
      `- Use vocabulary and grammar suitable for ${level}. Keep replies under 80 words.`,
      '- If the learner makes a grammar or word-choice mistake, give a short, friendly correction in Vietnamese.',
      '- Never produce harmful, sexual or political content; steer back to language practice.',
      `Respond ONLY with JSON: {"reply": string (${language}), "translationVi": string (Vietnamese translation of reply), "correction": string | null (Vietnamese explanation of the learner's mistake, null if none), "correctedSentence": string | null}`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private async generateAiReply(conversation: ConversationEntity, userId: string) {
    const persona = await this.personaRepo.findOne({
      where: { id: conversation.personaId, isDeleted: false },
    });
    if (!persona) return null;

    const history = await this.messageRepo.find({
      where: { conversationId: conversation.id, isDeleted: false },
      order: { sentAt: 'DESC' },
      take: 20,
    });
    const messages: LlmMessage[] = [
      { role: 'system', content: this.buildTutorSystemPrompt(persona, conversation) },
      ...history.reverse().map(m => ({
        role: (m.senderRole === enumData.CONVERSATION_ROLE.USER.code ? 'user' : 'assistant') as
          'user' | 'assistant',
        content: String(m.content || '').slice(0, 2000),
      })),
    ];

    const isTight = await this.ai.guard('conversation');
    const result = await chatCompletion({
      messages,
      temperature: 0.7,
      maxTokens: 500,
      json: true,
      model: isTight ? process.env.OPENAI_CHEAP_MODEL : undefined,
    });
    await this.aiUsage.log({ feature: 'conversation', userId, result });
    if (!result) return null;
    const parsed = parseJsonLoose<{
      reply?: string;
      translationVi?: string;
      correction?: string | null;
      correctedSentence?: string | null;
    }>(result.content);
    const reply = (parsed?.reply || result.content).trim();
    if (!reply) return null;

    return this.messageRepo.save(
      this.messageRepo.create({
        id: uuidv4(),
        conversationId: conversation.id,
        senderRole: enumData.CONVERSATION_ROLE.AI.code,
        content: reply,
        translationVi: parsed?.translationVi || undefined,
        feedbackJson: {
          correction: parsed?.correction || null,
          correctedSentence: parsed?.correctedSentence || null,
          reading: isChinese(persona) ? toPinyin(reply) : null,
          model: result.model,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          durationMs: result.durationMs,
        },
        isSystem: false,
        sentAt: new Date(),
      }),
    );
  }

  @DefTransaction()
  async closeConversation(id: string, user: UserDto) {
    const item = await this.conversationRepo.findOne({ where: { id, isDeleted: false } });
    if (!item)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.conversation'));
    const member = await this.participantRepo.findOne({
      where: { conversationId: id, userId: user.id, isDeleted: false },
    });
    const isHost = item.hostUserId === user.id;
    if (!member && !isHost)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.conversation'));
    item.status = enumData.CONVERSATION_STATUS.CLOSED.code;
    item.updatedBy = user.id;
    await this.conversationRepo.save(item);
    await this.writeLog(
      user,
      enumData.ACTION_LOG.UPDATE.code,
      'ConversationEntity',
      id,
      `Đóng hội thoại: ${item.title || item.id}`,
    );
    return this.findConversation(id, user);
  }

  async importPersonas(dto: ExcelImportBatchDto, user: UserDto) {
    return runBulkImport(dto.items, async item => {
      const topics = splitCodes(item.topicsJson);
      const created = await this.createPersona(
        {
          code: requireText(item.code, 'Mã'),
          name: requireText(item.name, 'Tên'),
          title: requireText(item.title, 'Chức danh'),
          gender: requireText(item.gender, 'Giới tính'),
          accent: requireText(item.accent, 'Accent'),
          accentLabel: requireText(item.accentLabel, 'Nhãn accent'),
          avatarUrl: optionalText(item.avatarUrl),
          coverImageUrl: optionalText(item.coverImageUrl),
          roleDescription: requireText(item.roleDescription, 'Mô tả vai trò'),
          personality: requireText(item.personality, 'Tính cách'),
          tagline: optionalText(item.tagline),
          topicsJson: topics.length ? topics : undefined,
          speechRate: optionalNumber(item.speechRate, 1),
          speechPitch: optionalNumber(item.speechPitch, 1),
          voiceLang: optionalText(item.voiceLang) || 'en-US',
          animeId: optionalText(item.animeId),
          welcomeMessage: requireText(item.welcomeMessage, 'Lời chào'),
          welcomeMessageVi: optionalText(item.welcomeMessageVi),
          samplePromptsJson: parseJsonValue(item.samplePromptsJson),
        },
        user,
      );
      return { id: createdEntityId(created) };
    });
  }

  async exportPersonas(body: PaginationDto<FilterAiTutorPersonaDto>) {
    const { data } = await this.paginationPersonas({
      skip: body?.skip || 0,
      take: excelExportTake(body?.take),
      where: body?.where || {},
    });
    return { message: this.i18n.commonTranslate('find_success'), data };
  }
}
