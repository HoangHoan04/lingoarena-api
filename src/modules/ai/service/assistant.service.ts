import { HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { enumData } from '~/common/enums/base.enum';
import { ApiException } from '~/common/systems/exceptions';
import { ConversationEntity, ConversationMessageEntity } from '~/entities';
import { QuotaService } from '../../platform/service';
import { AssistantMessageDto } from '../dto';
import { AiService } from './ai.service';

const TYPE = enumData.CONVERSATION_TYPE.ASSISTANT.code;
const { USER, AI } = enumData.CONVERSATION_ROLE;
/** Số tin gần nhất gửi kèm để AI hiểu mạch trò chuyện. */
const HISTORY = 10;
const TITLE_LENGTH = 60;

/** Trợ lý AI trong app. Mỗi câu hỏi tính một lượt AI giải thích. */
@Injectable()
export class AssistantService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly ai: AiService,
    private readonly quota: QuotaService,
  ) {}

  private chats() {
    return this.ds.getRepository(ConversationEntity);
  }

  private messages() {
    return this.ds.getRepository(ConversationMessageEntity);
  }

  private async own(id: string, userId: string) {
    const chat = await this.chats().findOneBy({
      id,
      hostUserId: userId,
      conversationType: TYPE,
      isDeleted: false,
    });
    if (!chat) throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    return chat;
  }

  private chatView(chat: ConversationEntity) {
    return { id: chat.id, title: chat.title, updatedAt: chat.lastMessageAt || chat.createdAt };
  }

  private messageView(row: ConversationMessageEntity) {
    const isAssistant = row.senderRole === AI.code;
    return {
      id: row.id,
      role: isAssistant ? 'assistant' : 'user',
      content: row.content,
      createdAt: row.sentAt,
      ...(isAssistant ? { rating: row.feedbackJson?.rating || null } : {}),
    };
  }

  async list(userId: string) {
    const rows = await this.chats().find({
      where: { hostUserId: userId, conversationType: TYPE, isDeleted: false },
      order: { lastMessageAt: 'DESC' },
      take: 100,
    });
    return rows.map(row => this.chatView(row));
  }

  async detail(id: string, userId: string) {
    const chat = await this.own(id, userId);
    const rows = await this.messages().find({
      where: { conversationId: id, isDeleted: false },
      order: { sentAt: 'ASC' },
    });
    return { ...this.chatView(chat), messages: rows.map(row => this.messageView(row)) };
  }

  /** Xóa hẳn cả tin nhắn, không giữ bản ẩn. */
  async remove(id: string, userId: string) {
    await this.own(id, userId);
    await this.chats().delete({ id });
    return { id };
  }

  async send(id: string, dto: AssistantMessageDto, userId: string) {
    const existing = id === 'new' ? null : await this.own(id, userId);
    if (!this.ai.available) throw unavailable();
    const history = existing
      ? await this.messages().find({
          where: { conversationId: existing.id, isDeleted: false },
          order: { sentAt: 'DESC' },
          take: HISTORY,
        })
      : [];
    const content = dto.content.trim();
    const askedAt = new Date();
    const remaining = await this.quota.consume(userId, 'aiExplain');
    const reply = await this.ask(userId, content, history.reverse(), dto.context).catch(
      async error => {
        await this.quota.refund(userId, 'aiExplain');
        throw error;
      },
    );
    // Chỉ lưu khi đã có câu trả lời, để không còn câu hỏi treo trong lịch sử.
    return this.ds.transaction(async manager => {
      const answeredAt = new Date(Math.max(Date.now(), askedAt.getTime() + 1));
      const chat = await manager.getRepository(ConversationEntity).save({
        ...(existing
          ? { id: existing.id }
          : {
              conversationType: TYPE,
              title: titleOf(content),
              hostUserId: userId,
              isPrivate: true,
              createdBy: userId,
            }),
        messageCount: (existing?.messageCount || 0) + 2,
        lastMessageAt: answeredAt,
      });
      const base = { conversationId: chat.id, createdBy: userId };
      const messages = await manager.getRepository(ConversationMessageEntity).save([
        { ...base, senderUserId: userId, senderRole: USER.code, content, sentAt: askedAt },
        { ...base, senderRole: AI.code, content: reply, sentAt: answeredAt },
      ]);
      return {
        chat: {
          id: chat.id,
          title: existing?.title || titleOf(content),
          updatedAt: answeredAt,
        },
        messages: messages.map(row => this.messageView(row as ConversationMessageEntity)),
        remaining,
      };
    });
  }

  private async ask(
    userId: string,
    question: string,
    history: ConversationMessageEntity[],
    context?: { path?: string; title?: string },
  ): Promise<string> {
    const result = await this.ai.json({
      feature: 'assistant',
      userId,
      maxTokens: 900,
      values: {
        page: [context?.title, context?.path].filter(Boolean).join(' · ') || '(không rõ)',
        history:
          history
            .map(
              row =>
                `${row.senderRole === AI.code ? 'Trợ lý' : 'Người học'}: ${row.content.slice(0, 700)}`,
            )
            .join('\n') || '(chưa có)',
        question,
      },
    });
    const reply = typeof result?.reply === 'string' ? result.reply.trim() : '';
    if (!reply) throw unavailable();
    return reply;
  }

  async rate(messageId: string, rating: 'UP' | 'DOWN' | null, userId: string) {
    const row = await this.messages().findOneBy({
      id: messageId,
      senderRole: AI.code,
      isDeleted: false,
    });
    if (!row) throw new NotFoundException('Không tìm thấy tin nhắn');
    await this.own(row.conversationId, userId);
    row.feedbackJson = rating ? { rating } : null;
    await this.messages().save(row);
    return this.messageView(row);
  }
}

const unavailable = () =>
  new ApiException(
    'Trợ lý AI đang không dùng được, bạn thử lại sau nhé',
    HttpStatus.SERVICE_UNAVAILABLE,
    { code: 'AI_UNAVAILABLE' },
  );

const titleOf = (content: string) => {
  const line = content.replace(/\s+/g, ' ');
  return line.length > TITLE_LENGTH ? `${line.slice(0, TITLE_LENGTH - 1).trimEnd()}…` : line;
};
