import { Param, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet } from '~/common/core/decorator';
import { JwtOptionalGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { LexiconService } from '../service';

@UseGuards(JwtOptionalGuard)
@DefController('')
export class UserLexiconController {
  constructor(private readonly service: LexiconService) {}

  @DefGet('dictionary/search', { summary: 'Tìm từ: tiếng Anh, tiếng Việt, pinyin, chữ Hán' })
  async search(@Query('q') q: string, @Query('lang') lang?: string) {
    return { data: await this.service.search(q, lang) };
  }

  @DefGet('dictionary/lookup', { summary: 'Chạm để tra' })
  async lookup(@Query('text') text: string, @Query('lang') lang?: string) {
    return { data: await this.service.lookup(text, lang) };
  }

  @DefGet('dictionary/items/:id', { summary: 'Chi tiết một mục' })
  async detail(@Param('id') id: string, @CurrentUser() user?: UserDto) {
    return { data: await this.service.detail(id, user?.id) };
  }

  @DefGet('hanzi/search', { summary: 'Tìm chữ Hán' })
  async searchHanzi(@Query('q') q: string) {
    return { data: await this.service.searchHanzi(q) };
  }

  @DefGet('hanzi/:char', { summary: 'Chi tiết chữ Hán' })
  async hanzi(@Param('char') char: string) {
    return { data: await this.service.hanzi(char) };
  }

  @DefGet('search', { summary: 'Tìm trong toàn ứng dụng' })
  async searchAll(@Query('q') q: string) {
    return { data: await this.service.searchAll(q) };
  }
}
