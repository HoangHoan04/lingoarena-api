import { Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import { AdminUserService } from '../service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('users')
export class AdminUsersController {
  constructor(private readonly users: AdminUserService) {}

  @DefPost('pagination', { summary: 'Danh sách người dùng' })
  paginationPost(@Body() body: PaginationDto<any>) {
    return this.users.pagination(body);
  }

  @DefGet(':id', { summary: 'Chi tiết người dùng' })
  async idGet(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.users.detail(id) };
  }

  @DefGet(':id/email', { summary: 'Xem email đầy đủ' })
  async idEmailGet(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.users.email(id, user) };
  }

  @DefPost(':id/suspend', { summary: 'Tạm khóa' })
  async idSuspendPost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.users.suspend(id, body.reason, user) };
  }

  @DefPost(':id/unsuspend', { summary: 'Mở khóa' })
  async idUnsuspendPost(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.users.unsuspend(id, user) };
  }

  @DefPost(':id/grant-plan', { summary: 'Tặng ngày dùng gói' })
  async idGrantPlanPost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.users.grantPlan(id, body, user) };
  }

  @DefPost(':id/export-data', { summary: 'Xuất dữ liệu cá nhân' })
  async idExportDataPost(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.users.exportData(id, user) };
  }

  @DefPost(':id/delete', { summary: 'Xóa theo yêu cầu' })
  async idDeletePost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    await this.users.remove(id, body.reason, user);
    return { message: 'Đã xóa tài khoản' };
  }
}
