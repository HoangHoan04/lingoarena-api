import { Body, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { DraftQuestionsDto, DraftWordsDto, ExistingWordsDto } from '../dto/bulk-draft.dto';
import { BulkDraftService } from '../service';

/** Sinh nháp cho bảng nhập nhanh. Quyền theo khu vực: `vocabulary` và `question`. */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('')
export class AdminBulkDraftController {
  constructor(private readonly drafts: BulkDraftService) {}

  @DefGet('vocabulary/drafts/status', { summary: 'Máy chủ có sinh nháp được không' })
  wordStatus() {
    return { data: this.drafts.status() };
  }

  @DefGet('question/drafts/status', { summary: 'Máy chủ có sinh nháp được không' })
  questionStatus() {
    return { data: this.drafts.status() };
  }

  @DefPost('vocabulary/words/existing', { summary: 'Từ nào đã có trong ngân hàng' })
  async existing(@Body() dto: ExistingWordsDto) {
    return { data: await this.drafts.existing(dto.headwords) };
  }

  @DefPost('vocabulary/words/draft', { summary: 'Sinh nháp từ vựng, chưa lưu' })
  async words(@Body() dto: DraftWordsDto, @CurrentUser() user: UserDto) {
    return { data: await this.drafts.words(dto, user) };
  }

  @DefPost('question/questions/draft', { summary: 'Sinh nháp câu hỏi, chưa lưu' })
  async questions(@Body() dto: DraftQuestionsDto, @CurrentUser() user: UserDto) {
    return { data: await this.drafts.questions(dto, user) };
  }
}
