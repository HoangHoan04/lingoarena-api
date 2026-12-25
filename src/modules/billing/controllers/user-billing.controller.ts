import { Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard, JwtOptionalGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { CreateOrderDto } from '../dto';
import { BillingService } from '../service';

@DefController('billing')
export class UserBillingController {
  constructor(private readonly service: BillingService) {}

  @UseGuards(JwtOptionalGuard)
  @DefGet('plans', { summary: 'Các gói' })
  async plans(@CurrentUser() user?: UserDto) {
    return { data: await this.service.plans(user) };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('me', { summary: 'Gói và lượt dùng của tôi' })
  async me(@CurrentUser() user: UserDto) {
    return { data: await this.service.me(user.id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('orders', { summary: 'Tạo đơn mua gói' })
  async create(@Body() dto: CreateOrderDto, @CurrentUser() user: UserDto) {
    return { data: await this.service.createOrder(user, dto.planCode, dto.months) };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('orders', { summary: 'Lịch sử đơn' })
  async orders(@CurrentUser() user: UserDto) {
    return { data: await this.service.myOrders(user.id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('orders/:id', { summary: 'Một đơn' })
  async order(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.service.order(user.id, id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('orders/:id/renew-code', { summary: 'Tạo mã thanh toán mới' })
  async renew(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.service.renewCode(user, id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('orders/:id/claim-paid', { summary: 'Báo đã chuyển khoản' })
  async claim(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.service.claimPaid(user.id, id) };
  }
}
