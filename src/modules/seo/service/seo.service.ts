import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { SeoWordPageEntity, VocabularyEntity } from '~/entities';
import { buildPublicWord } from '../../vocabulary/helpers';
import { GOOD_WORD_SQL, SLUG_SQL, wordSlug } from '../helpers';

type WordLink = { slug: string; headword: string; meaningVi: string; cefrLevel: string };

/** Dữ liệu cho các trang từ vựng công khai của trang người học. */
@Injectable()
export class SeoService {
  constructor(@Inject(DATA_SOURCE) private readonly ds: DataSource) {}

  /** Mọi từ đã mở, để dựng sơ đồ trang và trang danh sách. */
  async words(): Promise<(WordLink & { updatedAt: Date })[]> {
    return this.ds.query(
      `SELECT DISTINCT ON (p.slug) p.slug, v.headword, v."meaningVi", v."cefrLevel",
              max(greatest(v."updatedAt", p."createdAt")) OVER (PARTITION BY p.slug) AS "updatedAt"
       FROM seo_word_pages p
       JOIN vocabularies v ON v."normalizedWord" = p."normalizedWord" AND v."isDeleted" = false
       WHERE p."isDeleted" = false
       ORDER BY p.slug, v."cefrLevel", v."frequencyLevel", v.id`,
    );
  }

  async word(rawSlug: string) {
    const slug = wordSlug(rawSlug);
    const page = slug
      ? await this.ds.getRepository(SeoWordPageEntity).findOneBy({ slug, isDeleted: false })
      : null;
    const repo = this.ds.getRepository(VocabularyEntity);
    const find = (names: string[]) =>
      repo.find({
        where: { normalizedWord: In(names), isDeleted: false },
        relations: { relations: { relatedVocabulary: true } },
        order: { cefrLevel: 'ASC', frequencyLevel: 'ASC', id: 'ASC' },
      });
    let entries = slug ? await find([page?.normalizedWord ?? slug]) : [];
    if (!entries.length && slug) {
      // Từ ghép, từ có dấu nháy: so theo địa chỉ, chỉ chạy khi cách nhanh ở trên không ra.
      const rows: { normalizedWord: string }[] = await this.ds.query(
        `SELECT DISTINCT "normalizedWord" FROM vocabularies
         WHERE "isDeleted" = false AND ${SLUG_SQL('"normalizedWord"')} = $1 ORDER BY 1 LIMIT 1`,
        [slug],
      );
      if (rows.length) entries = await find([rows[0].normalizedWord]);
    }
    if (!entries.length) throw new NotFoundException('Không có từ này trong từ điển');

    const first = entries[0];
    const [others, more] = await Promise.all([
      // Nghĩa gây nhiễu cho câu đố trên trang. Thứ tự cố định theo từ để trang không đổi mỗi lần tải.
      this.ds.query(
        `SELECT headword, "meaningVi" FROM vocabularies
         WHERE "isDeleted" = false AND "partOfSpeech" = $1 AND "cefrLevel" = $2
           AND "normalizedWord" <> $3 AND "meaningVi" <> ALL($4::text[])
         ORDER BY md5(id::text || $3) LIMIT 3`,
        [
          first.partOfSpeech,
          first.cefrLevel,
          first.normalizedWord,
          entries.map(entry => entry.meaningVi),
        ],
      ) as Promise<{ headword: string; meaningVi: string }[]>,
      this.neighbors(slug, first.cefrLevel || ''),
    ]);
    return {
      slug,
      isIndexed: !!page,
      updatedAt: entries.reduce<Date | undefined>(
        (last, entry) =>
          !last || (entry.updatedAt && entry.updatedAt > last) ? entry.updatedAt : last,
        undefined,
      ),
      entries: entries.map(entry =>
        buildPublicWord({
          ...entry,
          relations: entry.relations?.filter(
            link => !link.isDeleted && link.relatedVocabulary && !link.relatedVocabulary.isDeleted,
          ),
        }),
      ),
      others,
      more,
    };
  }

  /** Mười hai từ đã mở cùng trình độ, xếp vòng tròn theo bảng chữ cái để trang nào cũng có liên kết tới. */
  private neighbors(slug: string, level: string): Promise<WordLink[]> {
    return this.ds.query(
      `SELECT slug, headword, "meaningVi", "cefrLevel" FROM (
         SELECT DISTINCT ON (p.slug) p.slug, v.headword, v."meaningVi", v."cefrLevel"
         FROM seo_word_pages p
         JOIN vocabularies v ON v."normalizedWord" = p."normalizedWord" AND v."isDeleted" = false
         WHERE p."isDeleted" = false AND p.slug <> $1
         ORDER BY p.slug, v."cefrLevel", v."frequencyLevel", v.id
       ) w WHERE "cefrLevel" = $2 ORDER BY (slug < $1), slug LIMIT 12`,
      [slug, level],
    );
  }

  /**
   * Mở thêm từ cho tới khi đủ `limit` trang. Từ dễ và hay gặp đi trước; từ đã mở thì giữ nguyên,
   * vì trang lúc mở lúc đóng sẽ bị công cụ tìm kiếm đánh giá thấp.
   */
  async openWords(limit: number): Promise<{ added: string[]; total: number; waiting: number }> {
    const good = `
      SELECT DISTINCT ON (slug) slug, "normalizedWord", "cefrLevel", "frequencyLevel" FROM (
        SELECT ${SLUG_SQL('v."normalizedWord"')} AS slug, v.* FROM vocabularies v WHERE ${GOOD_WORD_SQL('v')}
      ) g WHERE slug <> '' AND NOT EXISTS (SELECT 1 FROM seo_word_pages p WHERE p.slug = g.slug)
      ORDER BY slug, "cefrLevel", "frequencyLevel", "normalizedWord"`;
    return this.ds.transaction(async db => {
      await db.query(`LOCK TABLE seo_word_pages IN SHARE ROW EXCLUSIVE MODE`);
      const [{ n }] = await db.query(
        `SELECT count(*)::int AS n FROM seo_word_pages WHERE "isDeleted" = false`,
      );
      const rows: { slug: string }[] = await db.query(
        `INSERT INTO seo_word_pages (slug, "normalizedWord", "createdBy")
         SELECT slug, "normalizedWord", 'seed:seo' FROM (${good}) x
         ORDER BY "cefrLevel", "frequencyLevel", slug LIMIT $1 RETURNING slug`,
        [Math.max(0, limit - n)],
      );
      const [{ left }] = await db.query(`SELECT count(*)::int AS left FROM (${good}) x`);
      return { added: rows.map(row => row.slug), total: n + rows.length, waiting: left };
    });
  }
}
