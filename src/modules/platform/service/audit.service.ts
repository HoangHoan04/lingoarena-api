import { Injectable } from '@nestjs/common';
import { UserDto } from '~/dto';
import { ActionLogService } from '../../action-log/action-log.service';

/** Nhật ký thao tác của quản trị viên. Mã rỗng dùng cho đối tượng không có uuid. */
const NO_ID = '00000000-0000-0000-0000-000000000000';

@Injectable()
export class AuditService {
  constructor(private readonly logs: ActionLogService) {}

  log(
    user: UserDto,
    action: 'CREATE' | 'UPDATE' | 'DELETE' | 'VIEW',
    entityType: string,
    entityId: string | null,
    description: string,
    after: Record<string, any> = {},
  ) {
    return this.logs.create({
      entityId: entityId || NO_ID,
      entityType,
      actionType: action,
      createdBy: user.id,
      actorCode: user.username || user.email || user.id,
      actorName: user.fullName || user.name || user.username || 'Quản trị viên',
      description: description.slice(0, 1000),
      dataBefore: '{}',
      dataAfter: JSON.stringify(after),
    });
  }
}
