import { Body, Param, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  DefController,
  DefGet,
  DefPatch,
  DefPost,
  DefPut,
} from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import { SystemService } from '../service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('system')
export class AdminSystemController {
  constructor(private readonly system: SystemService) {}

  @DefGet('flags', { summary: 'Cờ tính năng' })
  async flagsGet() {
    return { data: await this.system.flags() };
  }

  @DefPost('flags', { summary: 'Thêm cờ' })
  async flagsPost(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.system.saveFlag(body, user) };
  }

  @DefPatch('flags/:key', { summary: 'Sửa cờ' })
  async flagsKeyPatch(
    @Param('key') key: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.system.saveFlag(body, user, key) };
  }

  @DefGet('settings', { summary: 'Cấu hình hệ thống' })
  async settingsGet() {
    return { data: await this.system.settings() };
  }

  @DefPut('settings', { summary: 'Lưu cấu hình' })
  async settingsPut(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.system.saveSettings(body, user) };
  }

  @DefGet('health', { summary: 'Tình trạng dịch vụ' })
  async healthGet() {
    return { data: await this.system.health() };
  }

  @DefPost('audit-log/pagination', { summary: 'Nhật ký thao tác' })
  auditLogPaginationPost(@Body() body: PaginationDto<any>) {
    return this.system.auditLog(body);
  }
}
