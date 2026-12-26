import { Body, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  DefController,
  DefDelete,
  DefGet,
  DefPost,
  DefPut,
} from '~/common/core/decorator';
import { JwtAuthGuard } from '~/common/guards';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { AcceptDto, FriendRequestDto, GameResultDto, PairInviteDto, ShopItemDto } from '../dto';
import {
  BadgeService,
  EngagementService,
  FriendService,
  GameService,
  LeagueService,
  QuestService,
  ShopService,
} from '../service';

@UseGuards(JwtAuthGuard)
@DefController('')
export class UserEngagementController {
  constructor(
    private readonly engagement: EngagementService,
    private readonly league: LeagueService,
    private readonly quests: QuestService,
    private readonly shop: ShopService,
    private readonly friends: FriendService,
    private readonly badges: BadgeService,
    private readonly games: GameService,
  ) {}

  @DefGet('league/current', { summary: 'Bảng giải đấu tuần này' })
  async currentLeague(@CurrentUser() user: UserDto) {
    return { data: await this.league.current(user) };
  }

  @DefGet('league/result', { summary: 'Kết quả tuần trước chưa xem' })
  async leagueResult(@CurrentUser() user: UserDto) {
    return { data: await this.league.unseenResult(user.id) };
  }

  @DefPost('league/result/seen', { summary: 'Đánh dấu đã xem kết quả giải đấu' })
  async leagueSeen(@CurrentUser() user: UserDto) {
    await this.league.markSeen(user.id);
    return { data: true };
  }

  @DefGet('quests', { summary: 'Nhiệm vụ ngày, tháng và nhiệm vụ đôi' })
  async listQuests(@CurrentUser() user: UserDto) {
    return { data: await this.quests.all(user.id) };
  }

  @DefPost('quests/pair/invite', { summary: 'Mời bạn làm nhiệm vụ đôi' })
  async invitePair(@Body() dto: PairInviteDto, @CurrentUser() user: UserDto) {
    return { data: await this.quests.invite(user.id, dto.friendUserId) };
  }

  @DefPost('quests/pair/:id/respond', { summary: 'Trả lời lời mời nhiệm vụ đôi' })
  async respondPair(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcceptDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.quests.respond(user.id, id, dto.accept) };
  }

  @DefPost('quests/:id/claim', { summary: 'Nhận thưởng nhiệm vụ' })
  async claim(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.quests.claim(user.id, id) };
  }

  @DefGet('gamification/me/achievements', { summary: 'Huy hiệu và tiến độ' })
  async achievements(@CurrentUser() user: UserDto) {
    return { data: await this.badges.list(user.id) };
  }

  @DefGet('streak', { summary: 'Lịch chuỗi ngày học' })
  async streak(@Query('month') month: string, @CurrentUser() user: UserDto) {
    return { data: await this.engagement.streak(user.id, month) };
  }

  @DefPost('streak/lost/seen', { summary: 'Đã xem thông báo mất chuỗi' })
  async streakLostSeen(@CurrentUser() user: UserDto) {
    await this.engagement.clearStreakLost(user.id);
    return { data: true };
  }

  @DefGet('shop', { summary: 'Cửa hàng' })
  async viewShop(@CurrentUser() user: UserDto) {
    return { data: await this.shop.view(user.id) };
  }

  @DefPost('shop/buy', { summary: 'Mua bằng đá quý' })
  async buy(@Body() dto: ShopItemDto, @CurrentUser() user: UserDto) {
    return { data: await this.shop.buy(user.id, dto.code, dto.variant) };
  }

  @DefPut('shop/equip', { summary: 'Dùng khung ảnh hoặc biểu tượng' })
  async equip(@Body() dto: ShopItemDto, @CurrentUser() user: UserDto) {
    return { data: await this.shop.equip(user.id, dto.code, dto.variant) };
  }

  @DefGet('friends', { summary: 'Bạn bè và XP tuần' })
  async listFriends(@CurrentUser() user: UserDto) {
    return { data: await this.friends.list(user.id) };
  }

  @DefGet('friends/requests', { summary: 'Lời mời kết bạn' })
  async friendRequests(@CurrentUser() user: UserDto) {
    return { data: await this.friends.requests(user.id) };
  }

  @DefPost('friends/requests', { summary: 'Gửi lời mời kết bạn' })
  async requestFriend(@Body() dto: FriendRequestDto, @CurrentUser() user: UserDto) {
    return { data: await this.friends.request(user.id, dto) };
  }

  @DefPut('friends/requests/:id', { summary: 'Trả lời lời mời kết bạn' })
  async respondFriend(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcceptDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.friends.respond(user.id, id, dto.accept) };
  }

  @DefGet('games/best', { summary: 'Kỷ lục trò chơi của tôi' })
  async gameBest(@CurrentUser() user: UserDto) {
    return { data: await this.games.best(user.id) };
  }

  @DefPost('games/:gameId/results', { summary: 'Ghi kết quả một ván, cộng XP' })
  async gameResult(
    @Param('gameId') gameId: string,
    @Body() dto: GameResultDto,
    @CurrentUser() user: UserDto,
  ) {
    if (!/^[a-z0-9-]{2,50}$/.test(gameId)) throw new BusinessException('Trò chơi không hợp lệ');
    return { data: await this.games.finish(user.id, gameId, dto) };
  }

  @DefGet('friends/activity', { summary: 'Hoạt động của bạn bè' })
  async friendActivity(@CurrentUser() user: UserDto) {
    return { data: await this.friends.activity(user.id) };
  }

  @DefPost('friends/activity/:id/cheer', { summary: 'Chúc mừng' })
  async cheer(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.friends.cheer(user.id, id) };
  }

  @DefGet('friends/profile/:username', { summary: 'Hồ sơ người học khác' })
  async friendProfile(@Param('username') username: string, @CurrentUser() user: UserDto) {
    return { data: await this.friends.profile(user.id, username) };
  }

  @DefDelete('friends/:userId', { summary: 'Hủy kết bạn' })
  async removeFriend(@Param('userId', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    await this.friends.remove(user.id, id);
    return { data: true };
  }
}
