import { BusinessException } from '~/common/systems/exceptions';
import { Injectable, NotFoundException } from '@nestjs/common';
import { FindOptionsWhere } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { enumData } from '~/common/enums/base.enum';
import { transformKeys } from '~/common/helpers';
import { attachmentsOf, attachOwnedMedia } from '~/common/helpers/attachment.helper';
import { PaginationDto, UserDto } from '~/dto';
import { SupportTicketEntity } from '~/entities';
import { SupportTicketMessageRepo, SupportTicketRepo, UserRepo } from '~/repositories';
import { UnaccentILike } from '~/typeorm/custom-operator';
import { ActionLogService } from '../../action-log/action-log.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { UploadFileService } from '../../upload-file/upload-file.service';
import {
  CreateContactDto,
  CreateSupportTicketDto,
  CreateTicketMessageDto,
  FilterSupportDto,
  PatchTicketStatusDto,
  UpdateSupportTicketDto,
} from '../dto';

const MESSAGE_OWNER = 'SupportTicketMessageEntity';

@Injectable()
export class SupportService {
  constructor(
    private readonly supportTicketRepo: SupportTicketRepo,
    private readonly supportTicketMessageRepo: SupportTicketMessageRepo,
    private readonly userRepo: UserRepo,
    private readonly i18n: I18nCustomService,
    private readonly actionLogService: ActionLogService,
    private readonly uploads: UploadFileService,
  ) {}

  private actorName(user?: UserDto) {
    return user?.fullName || user?.name || user?.username || user?.email || 'Guest';
  }

  private async writeLog(
    user: UserDto | undefined,
    actionType: string,
    entityType: string,
    entityId: string,
    description: string,
  ) {
    if (!user?.id) return;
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

  private ticketNumber() {
    return `TK${Date.now()}${Math.floor(Math.random() * 1000)}`;
  }

  private async resolveContactOwnerId(user?: UserDto) {
    if (user?.id) return user.id;
    const admin = await this.userRepo.findOne({
      where: { email: 'admin@lingoarena.com', isDeleted: false },
    });
    if (!admin) throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.user'));
    return admin.id;
  }

  @DefTransaction()
  async createContact(dto: CreateContactDto, user?: UserDto) {
    const ownerId = await this.resolveContactOwnerId(user);
    const description = [
      `Người gửi: ${dto.name}`,
      `Email: ${dto.email}`,
      dto.phone ? `SĐT: ${dto.phone}` : null,
      '',
      dto.message,
    ]
      .filter(item => item !== null)
      .join('\n');
    const ticket = await this.supportTicketRepo.save(
      this.supportTicketRepo.create({
        id: uuidv4(),
        ticketNumber: this.ticketNumber(),
        userId: ownerId,
        category: enumData.TICKET_CATEGORY.OTHER.code,
        subject: dto.subject,
        description,
        priority: enumData.TICKET_PRIORITY.MEDIUM.code,
        createdBy: user?.id || ownerId,
      }),
    );
    await this.supportTicketMessageRepo.save(
      this.supportTicketMessageRepo.create({
        id: uuidv4(),
        supportTicketId: ticket.id,
        senderUserId: user?.id || ownerId,
        senderRole: enumData.TICKET_SENDER_ROLE.USER.code,
        content: description,
        isInternalNote: false,
        sentAt: new Date(),
        createdBy: user?.id || ownerId,
      }),
    );
    await this.writeLog(
      user,
      enumData.ACTION_LOG.CREATE.code,
      'SupportTicketEntity',
      ticket.id,
      `Liên hệ: ${ticket.subject}`,
    );
    return { message: this.i18n.commonTranslate('save_success'), data: transformKeys(ticket) };
  }

  async paginationTickets(body: PaginationDto<FilterSupportDto>, userId?: string) {
    const { skip = 0, take = 20, where = {} as FilterSupportDto } = body;
    const whereCon: FindOptionsWhere<SupportTicketEntity> = { isDeleted: where.isDeleted ?? false };
    if (userId) whereCon.userId = userId;
    if (where.userId && !userId) whereCon.userId = where.userId;
    if (where.keyword) whereCon.subject = UnaccentILike(`%${where.keyword}%`);
    if (where.status) whereCon.status = where.status;
    if (where.category) whereCon.category = where.category;
    if (where.priority) whereCon.priority = where.priority;
    const [data, total] = await this.supportTicketRepo.findAndCount({
      where: whereCon,
      skip,
      take: take || 20,
      order: { createdAt: 'DESC' },
    });
    if (userId) return { data: transformKeys(data), total };
    const users = await this.requesters(data.map(item => item.userId));
    const rows = data.map(item => ({ ...item, user: users.get(item.userId) || null }));
    return { data: transformKeys(rows), total };
  }

  async counts() {
    const rows: { status: string; count: number }[] = await this.supportTicketRepo.manager.query(
      `SELECT status, count(*)::int AS count FROM support_tickets WHERE "isDeleted" = false GROUP BY 1`,
    );
    const zero = Object.keys(enumData.TICKET_STATUS).map(code => [code, 0]);
    return {
      data: Object.fromEntries([...zero, ...rows.map(row => [row.status, row.count])]),
    };
  }

  private async requesters(ids: string[]): Promise<Map<string, any>> {
    const rows = await this.supportTicketRepo.manager.query(
      `SELECT u.id, COALESCE(NULLIF(p."fullName", ''), p."displayName", u.username) AS "fullName", u."createdAt",
         COALESCE((SELECT "planCode" FROM entitlements e WHERE e."userId" = u.id AND e."isDeleted" = false
           AND e."startsAt" <= now() AND (e."endsAt" IS NULL OR e."endsAt" > now())
           ORDER BY (e."planCode" = 'PRO') DESC LIMIT 1), 'FREE') AS plan
       FROM users u LEFT JOIN user_profiles p ON p."userId" = u.id WHERE u.id = ANY($1::uuid[])`,
      [[...new Set(ids)]],
    );
    return new Map(rows.map((row: any) => [row.id, row]));
  }

  /** Có `userId` thì chỉ nhận đơn của chính người đó. */
  private async relatedOrder(id?: string, userId?: string) {
    if (!id) return null;
    const [row] = await this.supportTicketRepo.manager.query(
      `SELECT id, code, status FROM billing_orders WHERE id = $1 AND ($2::uuid IS NULL OR "userId" = $2)
       UNION ALL SELECT id, "orderNumber", status FROM orders WHERE id = $1 AND ($2::uuid IS NULL OR "userId" = $2)`,
      [id, userId || null],
    );
    return row || null;
  }

  async findTicket(id: string, userId?: string) {
    const item = await this.supportTicketRepo.findOne({
      where: { id, ...(userId ? { userId } : {}) },
      relations: { messages: true },
      order: { messages: { sentAt: 'ASC' } },
    });
    if (!item)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.support_ticket'));
    item.messages = (item.messages || []).filter(
      message => !message.isDeleted && (!userId || !message.isInternalNote),
    );
    const files = await attachmentsOf(
      this.supportTicketRepo.manager,
      MESSAGE_OWNER,
      item.messages.map(message => message.id),
    );
    const extra = {
      ...(userId ? {} : { user: (await this.requesters([item.userId])).get(item.userId) || null }),
      order: await this.relatedOrder(item.relatedOrderId),
      messages: item.messages.map(message => ({
        ...message,
        attachments: files.get(message.id) || [],
      })),
    };
    return {
      message: this.i18n.commonTranslate('find_success'),
      data: transformKeys({ ...item, ...extra }),
    };
  }

  @DefTransaction()
  async createTicket(dto: CreateSupportTicketDto, user: UserDto) {
    if (dto.relatedOrderId && !(await this.relatedOrder(dto.relatedOrderId, user.id))) {
      throw new BusinessException('Không tìm thấy đơn hàng');
    }
    const ticket = await this.supportTicketRepo.save(
      this.supportTicketRepo.create({
        id: uuidv4(),
        ticketNumber: this.ticketNumber(),
        userId: user.id,
        category: dto.category,
        subject: dto.subject,
        description: dto.message,
        priority: dto.priority || enumData.TICKET_PRIORITY.MEDIUM.code,
        relatedOrderId: dto.relatedOrderId,
        createdBy: user.id,
      }),
    );
    const message = await this.supportTicketMessageRepo.save(
      this.supportTicketMessageRepo.create({
        id: uuidv4(),
        supportTicketId: ticket.id,
        senderUserId: user.id,
        senderRole: enumData.TICKET_SENDER_ROLE.USER.code,
        content: dto.message,
        isInternalNote: false,
        sentAt: new Date(),
        createdBy: user.id,
      }),
    );
    await this.attach(message.id, dto.mediaAssetIds, user);
    await this.writeLog(
      user,
      enumData.ACTION_LOG.CREATE.code,
      'SupportTicketEntity',
      ticket.id,
      `Tạo phiếu: ${ticket.ticketNumber}`,
    );
    return this.findTicket(ticket.id, user.id);
  }

  @DefTransaction()
  async updateTicket(id: string, dto: UpdateSupportTicketDto, user: UserDto) {
    const item = await this.supportTicketRepo.findOne({
      where: { id, userId: user.id, isDeleted: false },
    });
    if (!item)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.support_ticket'));
    Object.assign(item, {
      subject: dto.subject ?? item.subject,
      category: dto.category ?? item.category,
      priority: dto.priority ?? item.priority,
      updatedBy: user.id,
    });
    await this.supportTicketRepo.save(item);
    await this.writeLog(
      user,
      enumData.ACTION_LOG.UPDATE.code,
      'SupportTicketEntity',
      id,
      `Cập nhật phiếu: ${item.ticketNumber}`,
    );
    return this.findTicket(id, user.id);
  }

  @DefTransaction()
  async addMessage(ticketId: string, dto: CreateTicketMessageDto, user: UserDto, asAdmin = false) {
    const ticket = await this.supportTicketRepo.findOne({
      where: { id: ticketId, ...(asAdmin ? {} : { userId: user.id }), isDeleted: false },
    });
    if (!ticket)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.support_ticket'));
    const message = await this.supportTicketMessageRepo.save(
      this.supportTicketMessageRepo.create({
        id: uuidv4(),
        supportTicketId: ticketId,
        senderUserId: user.id,
        senderRole: asAdmin
          ? enumData.TICKET_SENDER_ROLE.AGENT.code
          : enumData.TICKET_SENDER_ROLE.USER.code,
        content: dto.message,
        isInternalNote: asAdmin ? Boolean(dto.isInternal) : false,
        sentAt: new Date(),
        createdBy: user.id,
      }),
    );
    await this.attach(message.id, dto.mediaAssetIds, user);
    if (!message.isInternalNote) {
      const { OPEN, IN_PROGRESS, WAITING_CUSTOMER, RESOLVED, CLOSED } = enumData.TICKET_STATUS;
      if (asAdmin) {
        ticket.firstRespondedAt ??= new Date();
        if (ticket.status === OPEN.code) ticket.status = IN_PROGRESS.code;
      } else if (
        [WAITING_CUSTOMER.code, RESOLVED.code, CLOSED.code].includes(ticket.status as any)
      ) {
        // Nhắn vào phiếu đã đóng thì mở lại, để tin không bị bỏ sót.
        ticket.status = OPEN.code;
        ticket.resolvedAt = null;
        ticket.closedAt = null;
      }
      ticket.lastMessageAt = message.sentAt;
      ticket.updatedBy = user.id;
      await this.supportTicketRepo.save(ticket);
    }
    await this.writeLog(
      user,
      enumData.ACTION_LOG.CREATE.code,
      'SupportTicketMessageEntity',
      message.id,
      'Gửi tin nhắn hỗ trợ',
    );
    return this.findTicket(ticketId, asAdmin ? undefined : user.id);
  }

  private attach(messageId: string, mediaAssetIds: string[] | undefined, user: UserDto) {
    return attachOwnedMedia(this.supportTicketRepo.manager, {
      ownerType: MESSAGE_OWNER,
      ownerId: messageId,
      purpose: enumData.MEDIA_PURPOSE.IMAGE.code,
      mediaAssetIds,
      userId: user.id,
    });
  }

  uploadFile(file: Express.Multer.File, user: UserDto) {
    return this.uploads.saveAsset(file, user.id);
  }

  /** Người học tự đóng phiếu của mình. */
  async closeOwn(id: string, user: UserDto) {
    const { data: ticket } = await this.findTicket(id, user.id);
    const { CLOSED } = enumData.TICKET_STATUS;
    if ((ticket as any).status !== CLOSED.code) {
      await this.patchStatus(id, { status: CLOSED.code }, user);
    }
    return this.findTicket(id, user.id);
  }

  @DefTransaction()
  async patchStatus(id: string, dto: PatchTicketStatusDto, user: UserDto) {
    const item = await this.supportTicketRepo.findOne({ where: { id, isDeleted: false } });
    if (!item)
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found.support_ticket'));
    if (!Object.keys(enumData.TICKET_STATUS).includes(dto.status)) {
      throw new BusinessException('Trạng thái không hợp lệ');
    }
    item.status = dto.status;
    if (dto.status === enumData.TICKET_STATUS.CLOSED.code) item.closedAt = new Date();
    if (
      dto.status === enumData.TICKET_STATUS.RESOLVED.code ||
      dto.status === enumData.TICKET_STATUS.CLOSED.code
    ) {
      item.resolvedAt = new Date();
    }
    item.updatedBy = user.id;
    await this.supportTicketRepo.save(item);
    await this.writeLog(
      user,
      enumData.ACTION_LOG.UPDATE.code,
      'SupportTicketEntity',
      id,
      `Cập nhật trạng thái phiếu: ${dto.status}`,
    );
    return this.findTicket(id);
  }
}
