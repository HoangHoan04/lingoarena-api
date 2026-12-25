import { Body, Param, ParseUUIDPipe, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import {
  CurrentUser,
  DefController,
  DefDelete,
  DefGet,
  DefPost,
  DefPut,
} from '~/common/core/decorator';
import { JwtAuthGuard, JwtOptionalGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { PushSubscriptionDto, TrackEventsDto, UpdateUserSettingsDto } from '../../platform/dto';
import { PlatformService, PushService } from '../../platform/service';
import { AccountService } from '../service';

@DefController('')
export class UserAccountController {
  constructor(
    private readonly platform: PlatformService,
    private readonly push: PushService,
    private readonly account: AccountService,
  ) {}

  @UseGuards(JwtOptionalGuard)
  @DefGet('app-config', { summary: 'Cấu hình ứng dụng' })
  async appConfig(@CurrentUser() user?: UserDto) {
    return { data: await this.platform.appConfig(user) };
  }

  @DefGet('sources', { summary: 'Nguồn dữ liệu và giấy phép' })
  async sources() {
    return { data: await this.account.sources() };
  }

  @UseGuards(JwtOptionalGuard)
  @DefPost('events', { summary: 'Ghi sự kiện sử dụng' })
  async events(@Body() dto: TrackEventsDto, @CurrentUser() user?: UserDto) {
    return { data: { accepted: await this.platform.track(dto.events, user?.id) } };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('settings', { summary: 'Cài đặt của tôi' })
  async settings(@CurrentUser() user: UserDto) {
    return { data: await this.platform.userSettings(user.id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPut('settings', { summary: 'Sửa một phần cài đặt' })
  async updateSettings(@Body() dto: UpdateUserSettingsDto, @CurrentUser() user: UserDto) {
    return { data: await this.platform.updateUserSettings(user.id, dto) };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('settings/recordings', { summary: 'Bản ghi giọng nói đã giữ' })
  async recordings(@CurrentUser() user: UserDto) {
    return { data: await this.account.recordings(user.id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('settings/recordings/:id/audio', { summary: 'Nghe lại bản ghi của tôi' })
  async recordingAudio(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
    @Res() response: Response,
  ) {
    const audio = await this.account.recordingAudio(user.id, id);
    response.type('audio/wav').setHeader('Cache-Control', 'no-store').send(audio);
  }

  @UseGuards(JwtAuthGuard)
  @DefDelete('settings/recordings', { summary: 'Xóa mọi bản ghi' })
  async deleteRecordings(@CurrentUser() user: UserDto) {
    await this.account.deleteRecordings(user.id);
    return { message: 'Đã xóa mọi bản ghi' };
  }

  @UseGuards(JwtAuthGuard)
  @DefDelete('settings/recordings/:id', { summary: 'Xóa một bản ghi' })
  async deleteRecording(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    await this.account.deleteRecordings(user.id, id);
    return { message: 'Đã xóa bản ghi' };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('settings/export', { summary: 'Tải dữ liệu của tôi' })
  async export(@CurrentUser() user: UserDto, @Res() response: Response) {
    const data = await this.account.export(user.id);
    response
      .type('application/json; charset=utf-8')
      .setHeader('Cache-Control', 'no-store')
      .attachment('lingoarena-du-lieu.json')
      .send(JSON.stringify(data, null, 2));
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('me/stats', { summary: 'Số liệu hồ sơ' })
  async stats(@CurrentUser() user: UserDto) {
    return { data: await this.account.stats(user) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('push/subscriptions', { summary: 'Đăng ký nhận thông báo đẩy' })
  async subscribe(@Body() dto: PushSubscriptionDto, @CurrentUser() user: UserDto) {
    await this.push.subscribe(user.id, dto);
    return { message: 'Đã bật thông báo' };
  }

  @UseGuards(JwtAuthGuard)
  @DefDelete('push/subscriptions', { summary: 'Hủy nhận thông báo đẩy' })
  async unsubscribe(@Body() dto: PushSubscriptionDto, @CurrentUser() user: UserDto) {
    await this.push.unsubscribe(user.id, dto.endpoint);
    return { message: 'Đã tắt thông báo' };
  }

  @UseGuards(JwtAuthGuard)
  @DefPut('notification/read-all', { summary: 'Đọc hết thông báo' })
  async readAll(@CurrentUser() user: UserDto) {
    await this.account.readAllNotifications(user.id);
    return { message: 'Đã đọc hết thông báo' };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('notification/me/unread-count', { summary: 'Số thông báo chưa đọc' })
  async unreadCount(@CurrentUser() user: UserDto) {
    return { data: await this.account.unreadCount(user.id) };
  }
}
