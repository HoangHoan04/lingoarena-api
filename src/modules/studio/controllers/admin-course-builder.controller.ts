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
import { AiDraftService, LibraryService, CourseBuilderService, PublishService } from '../service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('course-builder')
export class AdminCourseBuilderController {
  constructor(
    private readonly builder: CourseBuilderService,
    private readonly publisher: PublishService,
    private readonly drafts: AiDraftService,
    private readonly library: LibraryService,
  ) {}

  @DefGet('courses', { summary: 'Các khóa' })
  async coursesGet() {
    return { data: await this.builder.courses() };
  }

  @DefPost('courses', { summary: 'Tạo khóa' })
  async coursesPost(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.builder.saveCourse(body, user) };
  }

  @DefPatch('courses/:id', { summary: 'Sửa khóa' })
  async coursesIdPatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.builder.saveCourse(body, user, id) };
  }

  @DefGet('courses/:id/tree', { summary: 'Cây nội dung' })
  async coursesIdTreeGet(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.builder.tree(id) };
  }

  @DefPut('courses/:id/reorder', { summary: 'Sắp lại thứ tự' })
  async coursesIdReorderPut(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return { data: await this.builder.reorder(id, body as any) };
  }

  @DefGet('courses/:id/publish-preview', { summary: 'Xem trước bản phát hành' })
  async coursesIdPublishPreviewGet(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.publisher.preview(id) };
  }

  @DefPost('courses/:id/publish', { summary: 'Xuất bản' })
  async coursesIdPublishPost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.publisher.publish(id, body, user) };
  }

  @DefPost('versions/pagination', { summary: 'Lịch sử phát hành' })
  versionsPaginationPost(@Body() body: PaginationDto<any>) {
    return this.publisher.pagination(body);
  }

  @DefPost('versions/:id/restore', { summary: 'Khôi phục bản cũ' })
  async versionsIdRestorePost(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.publisher.restore(id, user) };
  }

  @DefPut('versions/:id/rollout', { summary: 'Đổi tỷ lệ mở' })
  async versionsIdRolloutPut(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.publisher.rollout(id, body.rolloutPercent, user) };
  }

  @DefPost('sections', { summary: 'Thêm chặng' })
  async sectionsPost(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.builder.saveSection(body, user) };
  }

  @DefPatch('sections/:id', { summary: 'Sửa chặng' })
  async sectionsIdPatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.builder.saveSection(body, user, id) };
  }

  @DefDelete('sections/:id', { summary: 'Xóa chặng' })
  async sectionsIdDelete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.builder.remove('section', id, user) };
  }

  @DefPost('units', { summary: 'Thêm đơn vị' })
  async unitsPost(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.builder.saveUnit(body, user) };
  }

  @DefGet('units/:id', { summary: 'Chi tiết đơn vị' })
  async unitsIdGet(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.builder.unit(id) };
  }

  @DefPatch('units/:id', { summary: 'Sửa đơn vị' })
  async unitsIdPatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.builder.saveUnit(body, user, id) };
  }

  @DefDelete('units/:id', { summary: 'Xóa đơn vị' })
  async unitsIdDelete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.builder.remove('unit', id, user) };
  }

  @DefPost('lessons', { summary: 'Thêm bài học' })
  async lessonsPost(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.builder.saveLesson(body, user) };
  }

  @DefGet('lessons/:id', { summary: 'Chi tiết bài học' })
  async lessonsIdGet(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.builder.lesson(id) };
  }

  @DefPatch('lessons/:id', { summary: 'Sửa bài học' })
  async lessonsIdPatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.builder.saveLesson(body, user, id) };
  }

  @DefDelete('lessons/:id', { summary: 'Xóa bài học' })
  async lessonsIdDelete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.builder.remove('lesson', id, user) };
  }

  @DefPost('exercises', { summary: 'Thêm câu' })
  async exercisesPost(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.builder.saveExercise(body, user) };
  }

  @DefGet('exercises/:id', { summary: 'Chi tiết câu' })
  async exercisesIdGet(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.builder.exercise(id) };
  }

  @DefPatch('exercises/:id', { summary: 'Sửa câu' })
  async exercisesIdPatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.builder.saveExercise(body, user, id) };
  }

  @DefDelete('exercises/:id', { summary: 'Xóa câu' })
  async exercisesIdDelete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.builder.remove('exercise', id, user) };
  }

  @DefPut('lessons/:id/reorder', { summary: 'Sắp lại câu' })
  async lessonsIdReorderPut(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return { data: await this.builder.reorderExercises(id, body.ids) };
  }

  @DefPost('exercises/:id/duplicate', { summary: 'Nhân đôi câu' })
  async exercisesIdDuplicatePost(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.builder.duplicateExercise(id, user) };
  }

  @DefPost('exercises/:id/tts', { summary: 'Tạo âm thanh cho câu' })
  async exercisesIdTtsPost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { text: string; voice?: string; speed?: number },
  ) {
    return { data: await this.library.exerciseAudio(id, body) };
  }

  @DefPost('submit', { summary: 'Gửi duyệt' })
  async submitPost(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.builder.submit(body.type, body.id, user) };
  }

  @DefGet('exercise-types', { summary: 'Các dạng câu' })
  async exerciseTypesGet(@Query('language') language?: string) {
    return { data: await Promise.resolve(this.builder.exerciseTypes(language)) };
  }

  @DefGet('characters/:char', { summary: 'Dữ liệu một chữ Hán' })
  async charactersCharGet(@Param('char') char: string) {
    return { data: await this.builder.character(char) };
  }

  @DefGet('ai-draft/estimate', { summary: 'Ước tính chi phí sinh nháp' })
  async aiDraftEstimateGet(@Query('lessonId') lessonId?: string, @Query('count') count?: string) {
    return { data: await this.drafts.estimate(lessonId, Number(count) || undefined) };
  }

  @DefPost('ai-draft', { summary: 'Sinh nháp bằng AI' })
  async aiDraftPost(@Body() body: Record<string, any>, @CurrentUser() user: UserDto) {
    return { data: await this.drafts.create(body, user) };
  }

  @DefGet('ai-draft/jobs/:id', { summary: 'Tiến độ sinh nháp' })
  async aiDraftJobsIdGet(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.drafts.job(id) };
  }

  @DefPost('ai-draft/jobs/:id/accept', { summary: 'Nhận câu nháp' })
  async aiDraftJobsIdAcceptPost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.drafts.accept(id, body.itemIds, user) };
  }

  @DefPost('ai-draft/items/:id/regenerate', { summary: 'Sinh lại một câu' })
  async aiDraftItemsIdRegeneratePost(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.drafts.regenerate(id) };
  }

  @DefDelete('ai-draft/items/:id', { summary: 'Bỏ một câu nháp' })
  async aiDraftItemsIdDelete(@Param('id', ParseUUIDPipe) id: string) {
    await this.drafts.discard(id);
    return { message: 'Đã bỏ câu nháp' };
  }
}
