import { Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  DefController,
  DefDelete,
  DefGet,
  DefPatch,
  DefPost,
  DefPut,
} from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import { LeagueAdminService } from '../service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('quests')
export class AdminQuestsController {
  constructor(private readonly leagues: LeagueAdminService) {}

  @DefPost('pagination', { summary: 'Danh sách nhiệm vụ' })
  paginationPost(@Body() body: PaginationDto<any>) {
    return this.leagues.questPage(body);
  }

  @DefPost('', { summary: 'Thêm nhiệm vụ' })
  async post(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.leagues.saveQuest(body, user) };
  }

  @DefPut('activate/:id', { summary: 'Bật nhiệm vụ' })
  async activateIdPut(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    await this.leagues.setQuestActive(id, true, user);
    return { message: 'Đã bật nhiệm vụ' };
  }

  @DefPut('deactivate/:id', { summary: 'Tắt nhiệm vụ' })
  async deactivateIdPut(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    await this.leagues.setQuestActive(id, false, user);
    return { message: 'Đã tắt nhiệm vụ' };
  }

  @DefGet(':id', { summary: 'Chi tiết nhiệm vụ' })
  async idGet(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.leagues.quest(id) };
  }

  @DefPatch(':id', { summary: 'Sửa nhiệm vụ' })
  async idPatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.leagues.saveQuest(body, user, id) };
  }

  @DefDelete(':id', { summary: 'Tắt nhiệm vụ' })
  async idDelete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    await this.leagues.setQuestActive(id, false, user);
    return { message: 'Đã tắt nhiệm vụ' };
  }
}
