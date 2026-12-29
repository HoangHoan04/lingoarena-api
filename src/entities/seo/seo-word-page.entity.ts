import { Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

/**
 * Bảng `seo_word_pages` — những từ được mở cho công cụ tìm kiếm.
 * Mỗi dòng ứng với một trang `/tu-vung/<slug>` (một trang gộp mọi từ loại của từ đó).
 * Từ không có trong bảng vẫn xem được, nhưng trang được đánh dấu noindex.
 */
@Entity('seo_word_pages')
@Index('uq_seo_word_pages_slug_alive', ['slug'], { unique: true, where: '"isDeleted" = false' })
export class SeoWordPageEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 120 })
  slug: string;

  /** Trùng `vocabularies.normalizedWord`. */
  @Column({ type: 'varchar', length: 100 })
  normalizedWord: string;
}
