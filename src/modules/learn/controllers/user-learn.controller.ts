import { Body, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPost, DefPut } from '~/common/core/decorator';
import { JwtAuthGuard, JwtOptionalGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import {
  AcceptPlacementDto,
  CompleteSessionDto,
  CompleteStoryDto,
  EnrollCourseDto,
  PlacementAnswerDto,
  ReportExerciseDto,
  SessionEventsDto,
  StartSessionV2Dto,
  StoryFilterDto,
} from '../dto';
import {
  PathService,
  PlacementService,
  SessionService,
  SnapshotService,
  StoryService,
} from '../service';
import { PINYIN_CHART } from '../service/pinyin-chart';

@DefController('')
export class UserLearnController {
  constructor(
    private readonly paths: PathService,
    private readonly snapshots: SnapshotService,
    private readonly sessions: SessionService,
    private readonly placement: PlacementService,
    private readonly stories: StoryService,
  ) {}

  @UseGuards(JwtOptionalGuard)
  @DefGet('learn/courses', { summary: 'Các khóa đang mở' })
  async courses(@CurrentUser() user?: UserDto) {
    return { data: await this.snapshots.publicCourses(user) };
  }

  @DefGet('learn/pinyin', { summary: 'Bảng pinyin' })
  pinyin() {
    return { data: PINYIN_CHART };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('learn/me/courses', { summary: 'Khóa của tôi' })
  async myCourses(@CurrentUser() user: UserDto) {
    return { data: await this.paths.myCourses(user.id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('learn/me/courses', { summary: 'Bắt đầu học một khóa' })
  async enroll(@Body() dto: EnrollCourseDto, @CurrentUser() user: UserDto) {
    return { data: await this.paths.enroll(user, dto) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPut('learn/me/courses/:courseId/activate', { summary: 'Đổi khóa đang học' })
  async activate(@Param('courseId', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.paths.activate(user, id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('learn/me/onboarding/complete', { summary: 'Xong phần bắt đầu' })
  async onboarding(@CurrentUser() user: UserDto) {
    await this.paths.completeOnboarding(user.id);
    return { data: true };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('learn/home', { summary: 'Thanh trên và cột phải của màn Học' })
  async home(@CurrentUser() user: UserDto) {
    return { data: await this.paths.home(user) };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('learn/path', { summary: 'Đường học' })
  async path(@CurrentUser() user: UserDto, @Query('courseId') courseId?: string) {
    return { data: await this.paths.path(user, courseId) };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('learn/units/:id', { summary: 'Một đơn vị' })
  async unit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.paths.unit(user.id, id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('learn/units/:id/tips', { summary: 'Mẹo của đơn vị' })
  async tips(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.paths.tips(user.id, id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('sessions', { summary: 'Bắt đầu phiên học' })
  async start(@Body() dto: StartSessionV2Dto, @CurrentUser() user: UserDto) {
    return { data: await this.sessions.start(user, dto) };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('sessions/:id', { summary: 'Tải lại phiên học' })
  async session(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.sessions.get(user.id, id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('sessions/:id/events', { summary: 'Ghi câu trả lời' })
  async events(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SessionEventsDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.sessions.record(user.id, id, dto.events) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('sessions/:id/complete', { summary: 'Kết thúc phiên học' })
  async complete(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteSessionDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.sessions.complete(user, id, dto) };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('sessions/:id/recap', { summary: 'Xem lại các câu' })
  async recap(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.sessions.recap(user.id, id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('exercises/:id/report', { summary: 'Báo lỗi một câu' })
  async report(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReportExerciseDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.stories.report(user, id, dto) };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('placement/:courseId', { summary: 'Thông tin bài xếp lớp' })
  async placementInfo(@Param('courseId', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.placement.info(user.id, id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('placement/:courseId/start', { summary: 'Bắt đầu xếp lớp' })
  async placementStart(@Param('courseId', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.placement.start(user.id, id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('placement/:id/answer', { summary: 'Trả lời câu xếp lớp' })
  async placementAnswer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PlacementAnswerDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.placement.answer(user.id, id, dto) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('placement/:id/accept', { summary: 'Nhận kết quả xếp lớp' })
  async placementAccept(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcceptPlacementDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.placement.accept(user, id, dto.startFrom) };
  }

  @UseGuards(JwtOptionalGuard)
  @DefPost('stories/pagination', { summary: 'Truyện phân cấp' })
  async listStories(@Body() body: PaginationDto<StoryFilterDto>, @CurrentUser() user?: UserDto) {
    return this.stories.pagination(body, user?.id);
  }

  @UseGuards(JwtOptionalGuard)
  @DefGet('stories/:id', { summary: 'Một truyện' })
  async story(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user?: UserDto) {
    return { data: await this.stories.detail(id, user?.id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('stories/:id/complete', { summary: 'Đọc xong truyện' })
  async completeStory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteStoryDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.stories.complete(user, id, dto) };
  }
}
