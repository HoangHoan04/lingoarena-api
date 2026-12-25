import { Body, Param, ParseUUIDPipe, Res, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser, DefController, DefGet, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard, JwtOptionalGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import {
  FilterAssessmentDto,
  FilterMyAttemptsDto,
  HeartbeatAssessmentAttemptDto,
  SaveAssessmentAnswerDto,
  SaveAttemptAudioDto,
  StartAssessmentAttemptDto,
} from '../dto';
import { AssessmentService } from '../service/assessment.service';

@ApiTags('User - Assessment')
@DefController('assessment')
export class UserAssessmentController {
  constructor(private readonly service: AssessmentService) {}

  @UseGuards(JwtOptionalGuard)
  @DefPost('pagination')
  pagination(@Body() body: PaginationDto<FilterAssessmentDto>) {
    return this.service.pagination(body);
  }

  @UseGuards(JwtOptionalGuard)
  @DefGet('by-slug/:slug')
  findBySlug(@Param('slug') slug: string) {
    return this.service.findBySlug(slug);
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('me/attempts/pagination')
  @ApiOperation({ summary: 'Lịch sử làm bài của tôi' })
  myAttempts(@Body() body: PaginationDto<FilterMyAttemptsDto>, @CurrentUser() user: UserDto) {
    return this.service.paginationMyAttempts(body, user);
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('start')
  start(@Body() dto: StartAssessmentAttemptDto, @CurrentUser() user: UserDto) {
    return this.service.startAttempt(dto, user);
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('attempts/:id')
  getAttempt(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.getAttempt(id, user);
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('attempts/:id/heartbeat')
  heartbeat(
    @Param('id') id: string,
    @Body() dto: HeartbeatAssessmentAttemptDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.heartbeatAttempt(id, dto, user);
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('attempts/:id/answers')
  saveAnswer(
    @Param('id') id: string,
    @Body() dto: SaveAssessmentAnswerDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.saveAnswer(id, dto, user);
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('attempts/:id/audio')
  @ApiOperation({ summary: 'Nộp bản ghi cho câu nói' })
  saveAudio(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveAttemptAudioDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.saveAudio(id, dto, user);
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('attempts/:id/audio/:attemptQuestionId')
  @ApiOperation({ summary: 'Nghe lại bản ghi của tôi' })
  async attemptAudio(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attemptQuestionId', ParseUUIDPipe) attemptQuestionId: string,
    @CurrentUser() user: UserDto,
    @Res() response: Response,
  ) {
    const row = await this.service.attemptAudio(id, attemptQuestionId, user);
    response.type(row.audioMimeType).setHeader('Cache-Control', 'no-store').send(row.audio);
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('attempts/:id/submit')
  submit(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.submitAttempt(id, user);
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('attempts/:id/result')
  result(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.getResult(id, user);
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('grading-tasks/:id/run')
  runGradingTask(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.runGradingTask(id, user, true);
  }
}
