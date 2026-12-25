import {
  Body,
  Param,
  ParseUUIDPipe,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, DefController, DefGet, DefPost, DefPut } from '~/common/core/decorator';
import { GradeAttemptAnswerDto } from '../../assessment/dto';
import { JwtAuthGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { UPLOAD_OPTIONS } from '../../upload-file/upload-file.controller';
import {
  AnnouncementDto,
  ClassroomSettingsDto,
  GradeSubmissionDto,
  JoinClassroomDto,
  RemindDto,
  SubmitAssignmentDto,
  TeachAssignmentDto,
} from '../dto';
import { ClassroomService, TeachService } from '../service';

@ApiBearerAuth()
@ApiTags('User - Classroom')
@UseGuards(JwtAuthGuard)
@DefController('classroom')
export class UserClassroomController {
  constructor(
    private readonly service: ClassroomService,
    private readonly teach: TeachService,
  ) {}

  @DefGet('me/classes')
  @ApiOperation({ summary: 'Lớp học của tôi' })
  myClasses(@CurrentUser() user: UserDto) {
    return this.service.myClasses(user);
  }

  @DefPost('join')
  @ApiOperation({ summary: 'Tham gia lớp bằng mã' })
  join(@Body() dto: JoinClassroomDto, @CurrentUser() user: UserDto) {
    return this.service.join(dto, user);
  }

  @DefPost('assignments/:id/submit')
  @ApiOperation({ summary: 'Nộp bài tập' })
  submitAssignment(
    @Param('id') id: string,
    @Body() dto: SubmitAssignmentDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.submitAssignment(id, dto, user);
  }

  @DefPost('assignments/:id/files')
  @ApiOperation({ summary: 'Tải lên một tệp để nộp bài' })
  @UseInterceptors(FileInterceptor('file', UPLOAD_OPTIONS))
  async uploadFile(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.teach.uploadFile(id, file, user) };
  }

  @DefGet('assignments/:id')
  @ApiOperation({ summary: 'Bài tập và bài nộp của tôi' })
  async assignment(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.teach.assignment(id, user) };
  }

  @DefGet('teach/assignments/:id/submissions')
  @ApiOperation({ summary: 'Giáo viên: bài nộp của một bài tập' })
  async submissions(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.teach.assignmentSubmissions(id, user) };
  }

  @DefPost('teach/submissions/:id/suggest')
  @ApiOperation({ summary: 'Giáo viên: AI gợi ý chấm' })
  async suggest(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.teach.suggest(id, user) };
  }

  @DefPut('teach/submissions/:id/grade')
  @ApiOperation({ summary: 'Giáo viên: chấm và trả bài' })
  async grade(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GradeSubmissionDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.teach.grade(id, dto, user) };
  }

  @DefGet('teach/submissions/:id/attempt')
  @ApiOperation({ summary: 'Giáo viên: câu nói, câu viết trong bài làm đề' })
  async attemptAnswers(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.teach.attemptAnswers(id, user) };
  }

  @DefPut('teach/submissions/:id/attempt/answers/:attemptQuestionId/grade')
  @ApiOperation({ summary: 'Giáo viên: chấm một câu nói hoặc viết trong bài làm đề' })
  async gradeAttemptAnswer(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attemptQuestionId', ParseUUIDPipe) attemptQuestionId: string,
    @Body() dto: GradeAttemptAnswerDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.teach.gradeAttemptAnswer(id, attemptQuestionId, dto, user) };
  }

  @DefPost(':id/leave')
  @ApiOperation({ summary: 'Rời lớp' })
  async leave(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    await this.teach.leave(id, user);
    return { message: 'Bạn đã rời lớp' };
  }

  @DefGet(':id/ranking')
  @ApiOperation({ summary: 'Bảng xếp hạng tuần này của lớp' })
  async ranking(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.teach.ranking(id, user) };
  }

  @DefPut(':id/teach/settings')
  @ApiOperation({ summary: 'Giáo viên: cài đặt của lớp' })
  async updateSettings(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ClassroomSettingsDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.teach.updateSettings(id, dto, user) };
  }

  @DefGet(':id/announcements')
  @ApiOperation({ summary: 'Bảng tin lớp' })
  async announcements(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.teach.announcements(id, user) };
  }

  @DefPost(':id/announcements')
  @ApiOperation({ summary: 'Giáo viên: đăng thông báo' })
  async announce(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnnouncementDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.teach.announce(id, dto, user) };
  }

  @DefGet(':id/teach/overview')
  @ApiOperation({ summary: 'Giáo viên: tổng quan lớp' })
  async overview(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.teach.overview(id, user) };
  }

  @DefGet(':id/teach/assignments')
  @ApiOperation({ summary: 'Giáo viên: bài đã giao' })
  async teachAssignments(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.teach.teachAssignments(id, user) };
  }

  @DefPost(':id/teach/assignments')
  @ApiOperation({ summary: 'Giáo viên: giao bài' })
  async createAssignment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TeachAssignmentDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.teach.createAssignment(id, dto, user) };
  }

  @DefPost(':id/teach/remind')
  @ApiOperation({ summary: 'Giáo viên: nhắc một học viên' })
  async remind(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RemindDto,
    @CurrentUser() user: UserDto,
  ) {
    await this.teach.remind(id, dto, user);
    return { message: 'Đã gửi lời nhắc' };
  }

  @DefGet(':id/teach/report')
  @ApiOperation({ summary: 'Giáo viên: báo cáo tháng' })
  async report(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
    @Query('month') month?: string,
  ) {
    return { data: await this.teach.report(id, month, user) };
  }

  @DefGet(':id')
  @ApiOperation({ summary: 'Chi tiết lớp học' })
  findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.userFindOne(id, user);
  }
}
