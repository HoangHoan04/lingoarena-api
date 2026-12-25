import { Body, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPost, DefPut } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { AiAdminService } from '../service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('ai')
export class AdminAiController {
  constructor(private readonly ai: AiAdminService) {}

  @DefGet('costs', { summary: 'Chi phí AI' })
  async costsGet(@Query('days') days?: string) {
    return { data: await this.ai.costs(days) };
  }

  @DefPut('guards', { summary: 'Mức chặn chi phí' })
  async guardsPut(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.ai.saveGuards(body, user) };
  }

  @DefGet('prompts', { summary: 'Các lời nhắc' })
  async promptsGet() {
    return { data: await this.ai.prompts() };
  }

  @DefPost('prompts/versions/:id/test', { summary: 'Chạy thử lời nhắc' })
  async promptsVersionsIdTestPost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return { data: await this.ai.test(id, body.samples) };
  }

  @DefPost('prompts/versions/:id/activate', { summary: 'Dùng bản này' })
  async promptsVersionsIdActivatePost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.ai.activate(id, body.rolloutPercent, user) };
  }

  @DefGet('prompts/:feature', { summary: 'Các bản của một lời nhắc' })
  async promptsFeatureGet(@Param('feature') feature: string) {
    return { data: await this.ai.prompt(feature) };
  }

  @DefPost('prompts/:feature/versions', { summary: 'Thêm bản nháp' })
  async promptsFeatureVersionsPost(
    @Param('feature') feature: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.ai.createVersion(feature, body.content, user) };
  }
}
