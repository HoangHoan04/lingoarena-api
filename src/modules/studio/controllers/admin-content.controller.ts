import { Body, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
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
import { LibraryService, ReviewService } from '../service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('content')
export class AdminContentController {
  constructor(
    private readonly reviews: ReviewService,
    private readonly library: LibraryService,
  ) {}

  @DefPost('review/pagination', { summary: 'Hàng chờ duyệt' })
  reviewPaginationPost(@Body() body: PaginationDto<any>) {
    return this.reviews.pagination(body);
  }

  @DefGet('review/counts', { summary: 'Số mục theo trạng thái' })
  async reviewCountsGet() {
    return { data: await this.reviews.counts() };
  }

  @DefGet('review/:id', { summary: 'Chi tiết mục duyệt' })
  async reviewIdGet(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.reviews.detail(id, user) };
  }

  @DefPost('review/:id/approve', { summary: 'Duyệt' })
  async reviewIdApprovePost(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.reviews.approve(id, user) };
  }

  @DefPost('review/:id/reject', { summary: 'Yêu cầu sửa' })
  async reviewIdRejectPost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.reviews.reject(id, body.comment, user) };
  }

  @DefPost('review/:id/comments', { summary: 'Thêm nhận xét' })
  async reviewIdCommentsPost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.reviews.comment(id, body.body, user) };
  }

  @DefPost('review/:id/native-approve', { summary: 'Người bản ngữ đã xem' })
  async reviewIdNativeApprovePost(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.reviews.nativeApprove(id, user) };
  }

  @DefPost('audio/pagination', { summary: 'Âm thanh nội dung' })
  audioPaginationPost(@Body() body: PaginationDto<any>) {
    return this.library.audioPage(body);
  }

  @DefGet('audio/counts', { summary: 'Số âm thanh theo trạng thái' })
  async audioCountsGet(@Query('courseId') courseId?: string) {
    return { data: await this.library.audioCounts(courseId) };
  }

  @DefPost('audio/generate', { summary: 'Tạo âm thanh' })
  async audioGeneratePost(@Body() body: Record<string, any>) {
    return { data: await this.library.generateAudio(body as any) };
  }

  @DefPut('audio/:id/status', { summary: 'Đổi trạng thái âm thanh' })
  async audioIdStatusPut(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return { data: await this.library.setAudioStatus(id, body.status, body.note) };
  }

  @DefPost('items/pagination', { summary: 'Mục kiến thức' })
  itemsPaginationPost(@Body() body: PaginationDto<any>) {
    return this.library.itemsPage(body);
  }

  @DefPost('items/import', { summary: 'Nhập mục kiến thức' })
  async itemsImportPost(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.library.importItems(body.items, user) };
  }

  @DefPost('items', { summary: 'Thêm mục kiến thức' })
  async itemsPost(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.library.saveItem(body, user) };
  }

  @DefGet('items/:id', { summary: 'Chi tiết mục' })
  async itemsIdGet(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.library.item(id) };
  }

  @DefPatch('items/:id', { summary: 'Sửa mục' })
  async itemsIdPatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.library.saveItem(body, user, id) };
  }

  @DefPost('items/:id/tts', { summary: 'Tạo âm thanh cho mục' })
  async itemsIdTtsPost(@Param('id', ParseUUIDPipe) id: string, @Body() body: Record<string, any>) {
    return { data: await this.library.itemTts(id, body?.voice) };
  }

  @DefPost('error-rates/pagination', { summary: 'Câu bị sai nhiều' })
  errorRatesPaginationPost(@Body() body: PaginationDto<any>) {
    return this.library.errorRates(body);
  }

  @DefGet('error-rates/:id', { summary: 'Tỷ lệ sai một câu' })
  async errorRatesIdGet(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.library.errorRate(id) };
  }

  @DefPost('error-rates/:id/send-to-review', { summary: 'Đưa câu vào duyệt' })
  async errorRatesIdSendToReviewPost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.library.sendToReview(id, body?.note, user) };
  }

  @DefPost('stories/pagination', { summary: 'Truyện phân cấp' })
  storiesPaginationPost(@Body() body: PaginationDto<any>) {
    return this.library.storiesPage(body);
  }

  @DefPost('stories', { summary: 'Thêm truyện' })
  async storiesPost(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.library.saveStory(body, user) };
  }

  @DefGet('stories/:id', { summary: 'Chi tiết truyện' })
  async storiesIdGet(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.library.story(id) };
  }

  @DefPatch('stories/:id', { summary: 'Sửa truyện' })
  async storiesIdPatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.library.saveStory(body, user, id) };
  }

  @DefDelete('stories/:id', { summary: 'Xóa truyện' })
  async storiesIdDelete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    await this.library.removeStory(id, user);
    return { message: 'Đã xóa truyện' };
  }
}
