import { Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  DefController,
  DefDelete,
  DefGet,
  DefPost,
  DefPut,
} from '~/common/core/decorator';
import { JwtAuthGuard, JwtOptionalGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import {
  CreateCourseReviewDto,
  EnrollCourseDto,
  FilterCourseDto,
  LessonNotesDto,
  LessonQuestionDto,
  UpdateLessonProgressDto,
} from '../dto';
import { CourseService, LessonQuestionService } from '../service';

@ApiTags('User - Course')
@DefController('course')
export class UserCourseController {
  constructor(
    private readonly service: CourseService,
    private readonly questions: LessonQuestionService,
  ) {}

  @UseGuards(JwtOptionalGuard)
  @DefPost('pagination')
  @ApiOperation({ summary: 'Danh sách khóa học công khai' })
  pagination(@Body() body: PaginationDto<FilterCourseDto>) {
    return this.service.publicPagination(body);
  }

  @UseGuards(JwtOptionalGuard)
  @DefGet('by-slug/:slug')
  @ApiOperation({ summary: 'Chi tiết khóa học theo slug' })
  findBySlug(@Param('slug') slug: string, @CurrentUser() user?: UserDto) {
    return this.service.findBySlug(slug, user?.id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @DefPost('enroll/:id')
  @ApiOperation({ summary: 'Ghi danh khóa học miễn phí' })
  enrollById(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.enroll(user.id, id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @DefPost('enroll')
  @ApiOperation({ summary: 'Ghi danh khóa học miễn phí' })
  enroll(@Body() dto: EnrollCourseDto, @CurrentUser() user: UserDto) {
    return this.service.enroll(user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @DefGet('me/enrollments')
  @ApiOperation({ summary: 'Danh sách khóa học đã ghi danh' })
  myEnrollments(@CurrentUser() user: UserDto) {
    return this.service.myEnrollments(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @DefGet('lessons/:id')
  @ApiOperation({ summary: 'Chi tiết bài học' })
  lesson(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.userLesson(id, user.id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @DefPost('lessons/:id/progress')
  @ApiOperation({ summary: 'Cập nhật tiến độ bài học' })
  progress(
    @Param('id') id: string,
    @Body() dto: UpdateLessonProgressDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.updateProgress(id, user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @DefGet('lessons/:id/notes')
  @ApiOperation({ summary: 'Ghi chú của tôi trong bài học' })
  async lessonNotes(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.service.lessonNotes(id, user.id) };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @DefPut('lessons/:id/notes')
  @ApiOperation({ summary: 'Lưu toàn bộ ghi chú của tôi trong bài học' })
  async saveLessonNotes(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LessonNotesDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.service.saveLessonNotes(id, user.id, dto.notes) };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @DefGet('lessons/:id/questions')
  @ApiOperation({ summary: 'Hỏi đáp dưới bài học' })
  async lessonQuestions(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.questions.list(id, user) };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @DefPost('lessons/:id/questions')
  @ApiOperation({ summary: 'Đặt câu hỏi hoặc trả lời dưới bài học' })
  async askLesson(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LessonQuestionDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.questions.create(id, dto, user) };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @DefDelete('lesson-questions/:id')
  @ApiOperation({ summary: 'Xóa câu hỏi hoặc câu trả lời của mình' })
  async removeLessonQuestion(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.questions.remove(id, user) };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @DefPost(':id/reviews')
  @ApiOperation({ summary: 'Đánh giá khóa học' })
  createReview(
    @Param('id') id: string,
    @Body() dto: CreateCourseReviewDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.createReview(id, dto, user);
  }
}
