import { Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPatch, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import { AuditService } from '../../platform/service';
import { MatchTransactionDto, ReasonDto } from '../dto';
import { BillingService } from '../service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('billing')
export class AdminBillingController {
  constructor(
    private readonly service: BillingService,
    private readonly audit: AuditService,
  ) {}

  @DefPost('orders/pagination', { summary: 'Đơn hàng' })
  orders(@Body() body: PaginationDto<any>) {
    return this.service.adminOrders(body);
  }

  @DefGet('orders/summary', { summary: 'Số liệu đơn hàng' })
  async summary() {
    return { data: await this.service.summary() };
  }

  @DefGet('orders/:id', { summary: 'Chi tiết đơn' })
  async order(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.service.adminOrder(id) };
  }

  @DefPost('orders/:id/match', { summary: 'Khớp giao dịch với đơn' })
  async match(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MatchTransactionDto,
    @CurrentUser() user: UserDto,
  ) {
    const data = await this.service.match(id, dto.transactionId, dto.reason, user.id);
    await this.audit.log(user, 'UPDATE', 'BillingOrder', id, `Khớp giao dịch cho đơn ${data.code}`);
    return { data };
  }

  @DefPost('orders/:id/activate', { summary: 'Kích hoạt tay' })
  async activate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
    @CurrentUser() user: UserDto,
  ) {
    const data = await this.service.activate(id, dto.reason, user.id);
    await this.audit.log(
      user,
      'UPDATE',
      'BillingOrder',
      id,
      `Kích hoạt tay đơn ${data.code}: ${dto.reason}`,
    );
    return { data };
  }

  @DefPost('orders/:id/refund', { summary: 'Ghi nhận hoàn tiền' })
  async refund(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
    @CurrentUser() user: UserDto,
  ) {
    const data = await this.service.refund(id, dto.reason, user.id);
    await this.audit.log(
      user,
      'UPDATE',
      'BillingOrder',
      id,
      `Hoàn tiền đơn ${data.code}: ${dto.reason}`,
    );
    return { data };
  }

  @DefGet('plans', { summary: 'Cấu hình gói' })
  async plans() {
    return { data: await this.service.adminPlans() };
  }

  @DefPatch('plans/:code', { summary: 'Sửa giá và hạn mức gói' })
  async updatePlan(
    @Param('code') code: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    const data = await this.service.updatePlan(code, body, user.id);
    await this.audit.log(user, 'UPDATE', 'BillingPlan', null, `Sửa gói ${code}`, body);
    return { data };
  }
}
