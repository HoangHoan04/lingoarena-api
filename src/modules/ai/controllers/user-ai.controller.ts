import { Body, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import {
  AssessPronunciationDto,
  CreateWritingDto,
  DisputeWritingDto,
  ExplainExerciseDto,
  GradeExerciseDto,
  SentenceCheckDto,
} from '../dto';
import { ExerciseAiService, PronunciationService, WritingService } from '../service';

@DefController('')
export class UserAiController {
  constructor(
    private readonly exercises: ExerciseAiService,
    private readonly pronunciation: PronunciationService,
    private readonly writing: WritingService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @DefPost('exercises/:id/grade', { summary: 'Chấm câu nói, câu viết, câu gõ lệch đáp án' })
  async grade(
    @Param('id') id: string,
    @Body() dto: GradeExerciseDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.exercises.grade(user.id, id, dto) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('exercises/:id/explain', { summary: 'AI giải thích câu sai' })
  async explain(
    @Param('id') id: string,
    @Body() dto: ExplainExerciseDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.exercises.explain(user.id, id, dto) };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('pronunciation/overview', { summary: 'Điểm từng âm của tôi' })
  async overview(@CurrentUser() user: UserDto, @Query('lang') lang?: string) {
    return { data: await this.pronunciation.overview(user.id, lang) };
  }

  @DefGet('pronunciation/ipa', { summary: 'Bảng 44 âm tiếng Anh' })
  ipa() {
    return { data: this.pronunciation.ipa() };
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('pronunciation/sentences', { summary: 'Câu luyện phát âm' })
  async sentences(
    @Query('lang') lang?: string,
    @Query('sound') sound?: string,
    @Query('limit') limit?: number,
  ) {
    return { data: await this.pronunciation.sentences(lang, sound, limit) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('pronunciation/assess', { summary: 'Chấm phát âm một câu' })
  async assess(@Body() dto: AssessPronunciationDto, @CurrentUser() user: UserDto) {
    return { data: await this.pronunciation.assess(user.id, dto) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('writing/submissions', { summary: 'Nộp bài viết' })
  async submit(@Body() dto: CreateWritingDto, @CurrentUser() user: UserDto) {
    return { data: await this.writing.create(user.id, dto) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('writing/submissions/pagination', { summary: 'Các bài viết của tôi' })
  submissions(@Body() body: PaginationDto<unknown>, @CurrentUser() user: UserDto) {
    return this.writing.pagination(user.id, body);
  }

  @UseGuards(JwtAuthGuard)
  @DefGet('writing/submissions/:id', { summary: 'Một bài viết và kết quả chấm' })
  async submission(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.writing.detail(user.id, id) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('writing/submissions/:id/dispute', { summary: 'Báo AI chấm sai' })
  async dispute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DisputeWritingDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.writing.dispute(user.id, id, dto.note) };
  }

  @UseGuards(JwtAuthGuard)
  @DefPost('writing/sentence-check', { summary: 'Chấm một câu dịch' })
  async checkSentence(@Body() dto: SentenceCheckDto, @CurrentUser() user: UserDto) {
    return { data: await this.exercises.checkSentence(user.id, dto) };
  }
}
