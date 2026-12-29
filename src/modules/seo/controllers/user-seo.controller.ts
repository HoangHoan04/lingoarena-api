import { Param } from '@nestjs/common';
import { DefController, DefGet } from '~/common/core/decorator';
import { SeoService } from '../service';

/** Mở công khai, chỉ đọc: máy chủ trang người học gọi để dựng trang từ vựng và sơ đồ trang. */
@DefController('seo')
export class UserSeoController {
  constructor(private readonly service: SeoService) {}

  @DefGet('words', { summary: 'Các từ đã mở cho công cụ tìm kiếm' })
  async words() {
    return { data: await this.service.words() };
  }

  @DefGet('words/:slug', { summary: 'Trang của một từ, gộp mọi từ loại' })
  async word(@Param('slug') slug: string) {
    return { data: await this.service.word(slug) };
  }
}
