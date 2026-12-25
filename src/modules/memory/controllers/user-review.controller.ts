import { Body, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefDelete, DefGet, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import {
  AddReviewItemDto,
  CustomWordDto,
  FinishReviewDto,
  ReviewAnswerDto,
  ReviewItemFilterDto,
} from '../dto';
import { MemoryService } from '../service';

@UseGuards(JwtAuthGuard)
@DefController('')
export class UserReviewController {
  constructor(private readonly service: MemoryService) {}

  @DefGet('review/summary', { summary: 'Tổng quan ôn tập' })
  async summary(@CurrentUser() user: UserDto) {
    return { data: await this.service.summary(user.id) };
  }

  @DefGet('review/due', { summary: 'Thẻ đến hạn' })
  async due(
    @CurrentUser() user: UserDto,
    @Query('limit') limit?: string,
    @Query('ahead') ahead?: string,
    @Query('courseId') courseId?: string,
  ) {
    return {
      data: await this.service.due(user.id, {
        limit: Number(limit) || undefined,
        ahead: ahead === 'true',
        courseId,
      }),
    };
  }

  @DefPost('review/answer', { summary: 'Đánh giá một thẻ' })
  async answer(@Body() dto: ReviewAnswerDto, @CurrentUser() user: UserDto) {
    return { data: await this.service.answer(user.id, dto) };
  }

  @DefPost('review/finish', { summary: 'Kết thúc lượt ôn' })
  async finish(@Body() dto: FinishReviewDto, @CurrentUser() user: UserDto) {
    return { data: await this.service.finish(user.id, dto) };
  }

  @DefPost('review/items/pagination', { summary: 'Kho kiến thức' })
  async items(@Body() body: PaginationDto<ReviewItemFilterDto>, @CurrentUser() user: UserDto) {
    return this.service.itemsPage(user.id, body);
  }

  @DefPost('review/items', { summary: 'Thêm mục vào lịch ôn' })
  async add(@Body() dto: AddReviewItemDto, @CurrentUser() user: UserDto) {
    return { data: await this.service.addOne(user.id, dto.itemId) };
  }

  @DefGet('review/items/:itemId', { summary: 'Chi tiết trí nhớ của một mục' })
  async item(@Param('itemId', ParseUUIDPipe) itemId: string, @CurrentUser() user: UserDto) {
    return { data: await this.service.itemDetail(user.id, itemId) };
  }

  @DefGet('vocabulary/me/notebook', { summary: 'Sổ tay từ vựng' })
  async notebook(@CurrentUser() user: UserDto, @Query('keyword') keyword?: string) {
    return this.service.notebook(user.id, keyword);
  }

  @DefPost('vocabulary/me/notebook/custom', { summary: 'Thêm từ tự nhập vào sổ tay' })
  async custom(@Body() dto: CustomWordDto, @CurrentUser() user: UserDto) {
    return { data: await this.service.addCustomWord(user.id, dto) };
  }

  @DefDelete('vocabulary/me/notebook/:wordId', { summary: 'Bỏ từ khỏi sổ tay' })
  async removeWord(@Param('wordId', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    await this.service.removeFromNotebook(user.id, id);
    return { data: true };
  }
}
