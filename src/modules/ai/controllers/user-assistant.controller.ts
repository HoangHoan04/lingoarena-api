import { Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  DefController,
  DefDelete,
  DefGet,
  DefPost,
  DefPut,
} from '~/common/core/decorator';
import { JwtAuthGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { AssistantMessageDto, RateMessageDto } from '../dto';
import { AssistantService } from '../service';

/** `new` để mở cuộc trò chuyện mới, còn lại phải là uuid. */
const chatIdPipe = new ParseUUIDPipe();

@UseGuards(JwtAuthGuard)
@DefController('assistant')
export class UserAssistantController {
  constructor(private readonly service: AssistantService) {}

  @DefGet('chats', { summary: 'Các cuộc trò chuyện với trợ lý AI' })
  async list(@CurrentUser() user: UserDto) {
    return { data: await this.service.list(user.id) };
  }

  @DefGet('chats/:id', { summary: 'Nội dung một cuộc trò chuyện' })
  async detail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.service.detail(id, user.id) };
  }

  @DefDelete('chats/:id', { summary: 'Xóa cuộc trò chuyện' })
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: UserDto) {
    return { data: await this.service.remove(id, user.id) };
  }

  @DefPost('chats/:id/messages', { summary: 'Hỏi trợ lý AI; id là `new` để mở cuộc mới' })
  async send(
    @Param('id') id: string,
    @Body() dto: AssistantMessageDto,
    @CurrentUser() user: UserDto,
  ) {
    if (id !== 'new') await chatIdPipe.transform(id, { type: 'param' });
    return { data: await this.service.send(id, dto, user.id) };
  }

  @DefPut('messages/:id/rating', { summary: 'Đánh giá câu trả lời của trợ lý' })
  async rate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RateMessageDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.service.rate(id, dto.rating, user.id) };
  }
}
