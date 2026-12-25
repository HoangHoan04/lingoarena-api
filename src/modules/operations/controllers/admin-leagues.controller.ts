import { Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPost, DefPut } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import { LeagueAdminService } from '../service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('leagues')
export class AdminLeaguesController {
  constructor(private readonly leagues: LeagueAdminService) {}

  @DefGet('current', { summary: 'Giải đấu tuần này' })
  async currentGet() {
    return { data: await this.leagues.current() };
  }

  @DefPut('rules', { summary: 'Đổi luật từ tuần sau' })
  async rulesPut(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.leagues.saveRules(body, user) };
  }

  @DefPost('groups/pagination', { summary: 'Danh sách nhóm' })
  groupsPaginationPost(@Body() body: PaginationDto<any>) {
    return this.leagues.groups(body);
  }

  @DefGet('groups/:id', { summary: 'Bảng xếp hạng một nhóm' })
  async groupsIdGet(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.leagues.group(id) };
  }

  @DefPost('groups/:id/recompute', { summary: 'Tính lại kết quả' })
  async groupsIdRecomputePost(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.leagues.recompute(id, user) };
  }
}
