import { Body, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, DefController, DefDelete, DefGet, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import {
  CreateArenaChallengeDto,
  CreateArenaRoomDto,
  FilterArenaDto,
  JoinArenaRoomDto,
  PracticeMatchDto,
  QueueArenaDto,
  RespondChallengeDto,
  SubmitArenaAnswerDto,
} from '../dto';
import { ArenaService, ArenaSocialService } from '../service';

@ApiBearerAuth()
@ApiTags('User - Arena')
@UseGuards(JwtAuthGuard)
@DefController('arena')
export class UserArenaController {
  constructor(
    private readonly service: ArenaService,
    private readonly social: ArenaSocialService,
  ) {}

  @DefGet('me/rating')
  @ApiOperation({ summary: 'Điểm Arena theo kỹ năng' })
  getMyRating(
    @Query('examStructureId') examStructureId: string,
    @Query('examSkillId') examSkillId: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.getMyRating(examStructureId || examSkillId, user);
  }

  @DefGet('me/matches')
  @ApiOperation({ summary: 'Trận đấu của tôi' })
  paginationMyMatches(
    @Body() body: PaginationDto<FilterArenaDto>,
    @Query('skip') skip: string,
    @Query('take') take: string,
    @CurrentUser() user: UserDto,
  ) {
    // Trình duyệt không gửi được thân trong GET nên phân trang nhận cả ở query.
    const page = {
      ...body,
      skip: Math.max(0, Number(body?.skip ?? skip) || 0),
      take: Math.min(100, Math.max(1, Number(body?.take ?? take) || 20)),
    };
    return this.service.paginationMyMatches(page, user);
  }

  @DefPost('challenges')
  @ApiOperation({ summary: 'Gửi lời thách đấu' })
  createChallenge(@Body() dto: CreateArenaChallengeDto, @CurrentUser() user: UserDto) {
    return this.service.createChallenge(dto, user);
  }

  @DefGet('challenges')
  @ApiOperation({ summary: 'Lời thách đấu đang chờ tôi trả lời' })
  async incomingChallenges(@CurrentUser() user: UserDto) {
    return { data: await this.social.incoming(user) };
  }

  @DefGet('challenges/:id')
  @ApiOperation({ summary: 'Trạng thái một lời thách đấu' })
  async challenge(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.social.challenge(id, user) };
  }

  @DefPost('challenges/:id/respond')
  @ApiOperation({ summary: 'Nhận hoặc từ chối lời thách đấu' })
  async respondChallenge(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RespondChallengeDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.social.respond(id, dto.accept, user) };
  }

  @DefPost('rooms')
  @ApiOperation({ summary: 'Mở phòng riêng' })
  async createRoom(@Body() dto: CreateArenaRoomDto, @CurrentUser() user: UserDto) {
    return { data: await this.social.createRoom(dto.examStructureId || dto.examSkillId, user) };
  }

  @DefPost('rooms/join')
  @ApiOperation({ summary: 'Vào phòng bằng mã 6 số' })
  async joinRoom(@Body() dto: JoinArenaRoomDto, @CurrentUser() user: UserDto) {
    return { data: await this.social.joinRoom(dto.code, user) };
  }

  @DefGet('rooms/:id')
  @ApiOperation({ summary: 'Trạng thái phòng riêng' })
  async room(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.social.room(id, user) };
  }

  @DefPost('rooms/:id/start')
  @ApiOperation({ summary: 'Chủ phòng bắt đầu trận' })
  async startRoom(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.social.startRoom(id, user) };
  }

  @DefDelete('rooms/:id')
  @ApiOperation({ summary: 'Đóng phòng, hoặc rời phòng nếu là khách' })
  async closeRoom(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.social.closeRoom(id, user) };
  }

  @DefDelete('queue/:id')
  @ApiOperation({ summary: 'Hủy chờ ghép trận' })
  cancelQueue(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return this.service.cancelQueue(id, user);
  }

  @DefPost('queue')
  @ApiOperation({ summary: 'Vào hàng đợi ghép trận' })
  queue(@Body() dto: QueueArenaDto, @CurrentUser() user: UserDto) {
    return this.service.queue(dto, user);
  }

  @DefGet('queue/:id')
  @ApiOperation({ summary: 'Kiểm tra hàng đợi' })
  getQueueTicket(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.getQueueTicket(id, user);
  }

  @DefPost('practice-match')
  @ApiOperation({ summary: 'Tạo trận luyện với bot' })
  practiceMatch(@Body() dto: PracticeMatchDto, @CurrentUser() user: UserDto) {
    return this.service.practiceMatch(dto, user);
  }

  @DefGet('matches/:id')
  @ApiOperation({ summary: 'Chi tiết trận đấu' })
  findMatch(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findMatch(id, user);
  }

  @DefPost('matches/:id/answers')
  @ApiOperation({ summary: 'Gửi câu trả lời Arena' })
  submitAnswer(
    @Param('id') id: string,
    @Body() dto: SubmitArenaAnswerDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.submitAnswer(id, dto, user);
  }

  @DefPost('matches/:id/finish')
  @ApiOperation({ summary: 'Kết thúc trận Arena' })
  finishMatch(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.finishMatch(id, user);
  }
}
