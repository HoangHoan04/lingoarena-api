import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In, IsNull } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { isUuid } from '~/common/helpers/validate.helper';
import { HanziCharacterEntity, LearningItemEntity, VocabularyEntity } from '~/entities';
import { hasHan, normalizeText, stripDiacritics } from '../../exercise/core';
import { buildSearchText, toPinyin } from './reading';

const like = (value: string) => value.replace(/[\\%_]/g, '\\$&');

/** Từ điển chung: mục kiến thức 2.0, từ vựng tiếng Anh v1 và bảng chữ Hán. */
export type CustomWord = {
  word: string;
  meaningVi: string;
  note?: string;
  example?: string;
  exampleTranslation?: string;
};

@Injectable()
export class LexiconService {
  constructor(@Inject(DATA_SOURCE) private readonly ds: DataSource) {}

  private items() {
    return this.ds.getRepository(LearningItemEntity);
  }

  toItem(row: LearningItemEntity) {
    return {
      id: row.id,
      language: row.language,
      kind: row.kind,
      text: row.key,
      reading: row.reading || undefined,
      meaningVi: row.meaningVi,
      meaningEn: row.meaningEn || undefined,
      level: row.level || undefined,
      hanViet: row.data?.hanViet || undefined,
      audioUrl: row.audioUrls?.[0],
      examples: row.data?.examples || undefined,
      partOfSpeech: row.data?.pos || undefined,
    };
  }

  toHanzi(row: HanziCharacterEntity) {
    return {
      char: row.char,
      pinyin: row.pinyin,
      meaningVi: row.meaningVi || '',
      hanViet: row.hanViet || undefined,
      strokeCount: row.strokeCount || undefined,
      radical: row.radical || undefined,
      components: row.components || [],
      decomposition: row.decomposition || undefined,
      level: row.level || undefined,
    };
  }

  /** Dữ liệu mục kiến thức sinh từ một từ của từ điển v1. */
  private fromVocabulary(word: VocabularyEntity): Partial<LearningItemEntity> {
    const examples = (word.examplesJson || [])
      .map((item: any) => ({ text: item.sentence, translation: item.translation }))
      .filter(item => item.text);
    return {
      language: 'en',
      kind: 'word',
      key: word.headword,
      reading: word.ipaUs || word.ipaUk || undefined,
      level: word.cefrLevel,
      meaningVi: word.meaningVi,
      meaningEn: word.definitionEn,
      audioUrls: [word.audioUsUrl, word.audioUkUrl].filter(Boolean),
      data: { pos: word.partOfSpeech, examples, collocations: word.collocationsJson || [] },
      source: word.source || 'LingoArena',
      license: word.license,
      legacyVocabularyId: word.id,
      searchText: buildSearchText({ key: word.headword, meaningVi: word.meaningVi }),
    };
  }

  /**
   * Lấy (hoặc tạo) mục kiến thức ứng với một từ v1. Hai từ v1 cùng chữ khác từ loại dùng
   * khóa có kèm từ loại để không đụng nhau.
   */
  async itemOfVocabulary(vocabularyId: string): Promise<LearningItemEntity | null> {
    const found = await this.items().findOneBy({
      legacyVocabularyId: vocabularyId,
      isDeleted: false,
    });
    if (found) return found;
    const word = await this.ds.getRepository(VocabularyEntity).findOneBy({ id: vocabularyId });
    if (!word) return null;
    const draft = this.fromVocabulary(word);
    const same = await this.items().findOneBy({
      language: 'en',
      kind: 'word',
      key: draft.key,
      ownerUserId: IsNull(),
      isDeleted: false,
    });
    if (same && !same.legacyVocabularyId) {
      await this.items().update(same.id, { legacyVocabularyId: vocabularyId });
      return { ...same, legacyVocabularyId: vocabularyId } as LearningItemEntity;
    }
    if (same) draft.key = `${draft.key} (${word.partOfSpeech})`;
    return this.items().save(this.items().create(draft));
  }

  /** `id` có thể là mục kiến thức hoặc từ v1; `create` cho phép tạo mục từ từ v1. */
  async resolve(id: string, create = false): Promise<LearningItemEntity> {
    if (!isUuid(id)) throw new NotFoundException('Không tìm thấy mục này');
    const item = await this.items().findOneBy({ id, isDeleted: false });
    if (item) return item;
    if (create) {
      const made = await this.itemOfVocabulary(id);
      if (made) return made;
    }
    const linked = await this.items().findOneBy({ legacyVocabularyId: id, isDeleted: false });
    if (linked) return linked;
    const word = await this.ds.getRepository(VocabularyEntity).findOneBy({ id, isDeleted: false });
    if (!word) throw new NotFoundException('Không tìm thấy mục này');
    return this.items().create({ id, ...this.fromVocabulary(word) });
  }

  async byIds(ids: string[]): Promise<Map<string, LearningItemEntity>> {
    const valid = [...new Set(ids.filter(id => isUuid(id)))];
    if (!valid.length) return new Map();
    const rows = await this.items().findBy({ id: In(valid) });
    return new Map(rows.map(row => [row.id, row]));
  }

  async search(q: string, lang?: string, take = 20) {
    const text = String(q || '').trim();
    if (!text) return [];
    const plain = stripDiacritics(text).replace(/[1-5]/g, '');
    const compact = plain.replace(/\s+/g, '');
    const rows = await this.ds.query(
      `SELECT * FROM (
         SELECT 'item' AS source, id, language, key AS text, reading, "meaningVi", level,
           CASE WHEN LOWER(key) = LOWER($1) THEN 0
                WHEN "searchText" LIKE $2 || '%' THEN 1
                WHEN REPLACE("searchText", ' ', '') LIKE '%|' || $3 || '|%' THEN 2
                ELSE 3 END AS rank
         FROM learning_items
         WHERE "isDeleted" = false AND "ownerUserId" IS NULL AND kind IN ('word', 'char')
           AND ($4::text IS NULL OR language = $4)
           AND (key LIKE '%' || $5 || '%' OR "searchText" LIKE '%' || $2 || '%' OR "searchText" LIKE '%' || $3 || '%')
         UNION ALL
         SELECT 'vocabulary', v.id, 'en', v.headword, COALESCE(v."ipaUs", v."ipaUk"), v."meaningVi", v."cefrLevel",
           CASE WHEN LOWER(v.headword) = LOWER($1) THEN 0 WHEN LOWER(v.headword) LIKE $2 || '%' THEN 1 ELSE 3 END
         FROM vocabularies v
         WHERE v."isDeleted" = false AND ($4::text IS NULL OR $4 = 'en')
           AND (LOWER(v.headword) LIKE $2 || '%' OR la_unaccent(LOWER(v."meaningVi")) LIKE '%' || $2 || '%')
           AND NOT EXISTS (SELECT 1 FROM learning_items i WHERE i."legacyVocabularyId" = v.id AND i."isDeleted" = false)
       ) found ORDER BY rank, LENGTH(text), text LIMIT $6`,
      [text, like(plain), like(compact), lang || null, like(text), take],
    );
    return rows.map(({ rank: _rank, ...row }: any) => row);
  }

  async hanziOf(text: string) {
    const chars = [...new Set([...String(text || '')].filter(hasHan))].slice(0, 20);
    if (!chars.length) return [];
    const rows = await this.ds
      .getRepository(HanziCharacterEntity)
      .findBy({ char: In(chars), isDeleted: false });
    const byChar = new Map(rows.map(row => [row.char, row]));
    return chars.filter(ch => byChar.has(ch)).map(ch => this.toHanzi(byChar.get(ch)));
  }

  /** Chạm để tra: khớp nguyên từ, thử thêm dạng gốc đơn giản của tiếng Anh. */
  async lookup(raw: string, lang?: string) {
    const text = normalizeText(raw);
    if (!text) return null;
    const language = lang || (hasHan(text) ? 'zh-Hans' : 'en');
    const forms = language === 'en' ? baseForms(text) : [text];
    const rows = await this.items().find({
      where: forms.map(key => ({ language, key, ownerUserId: IsNull(), isDeleted: false })),
    });
    const kinds = ['word', 'char', 'sentence', 'grammar', 'sound'];
    rows.sort(
      (a, b) =>
        forms.indexOf(a.key) - forms.indexOf(b.key) ||
        kinds.indexOf(a.kind) - kinds.indexOf(b.kind),
    );
    const chars = language === 'zh-Hans' ? await this.hanziOf(text) : undefined;
    if (rows[0]) return { ...this.toItem(rows[0]), chars };
    if (language === 'en') {
      const words = await this.ds
        .getRepository(VocabularyEntity)
        .find({ where: { normalizedWord: In(forms), isDeleted: false } });
      words.sort((a, b) => forms.indexOf(a.normalizedWord) - forms.indexOf(b.normalizedWord));
      if (words[0]) {
        return this.toItem(
          this.items().create({ id: words[0].id, ...this.fromVocabulary(words[0]) }),
        );
      }
      return null;
    }
    if (chars?.length === 1 && text.length === 1) {
      const [hanzi] = chars;
      return {
        id: null,
        language,
        kind: 'char',
        text: hanzi.char,
        reading: hanzi.pinyin,
        meaningVi: hanzi.meaningVi,
        hanViet: hanzi.hanViet,
        level: hanzi.level,
        chars,
      };
    }
    return null;
  }

  async detail(id: string, userId?: string) {
    const row = await this.resolve(id);
    if (row.ownerUserId && row.ownerUserId !== userId) {
      throw new NotFoundException('Không tìm thấy mục này');
    }
    const confusableKeys: string[] = row.data?.confusables || [];
    const [confusables, chars, card] = await Promise.all([
      confusableKeys.length
        ? this.items().find({
            where: {
              language: row.language,
              key: In(confusableKeys),
              ownerUserId: IsNull(),
              isDeleted: false,
            },
          })
        : [],
      row.language === 'zh-Hans' ? this.hanziOf(row.key) : undefined,
      userId
        ? this.ds.query(
            'SELECT 1 FROM memory_cards WHERE "userId" = $1 AND "itemId" = $2 LIMIT 1',
            [userId, row.id],
          )
        : [],
    ]);
    return {
      ...this.toItem(row),
      collocations: row.data?.collocations?.length ? row.data.collocations : undefined,
      commonMistakes: row.data?.commonMistakes || undefined,
      measureWord: row.data?.measureWord || undefined,
      pattern: row.data?.pattern || undefined,
      confusables: confusables.length ? confusables.map(item => this.toItem(item)) : undefined,
      chars,
      inReview: card.length > 0,
    };
  }

  async searchHanzi(q: string) {
    const text = String(q || '').trim();
    if (!text) return [];
    if (hasHan(text)) return this.hanziOf(text);
    const plain = stripDiacritics(text).replace(/[1-5]/g, '');
    const rows = await this.ds
      .getRepository(HanziCharacterEntity)
      .createQueryBuilder('h')
      .where('h.isDeleted = false')
      .andWhere(
        `(la_unaccent(LOWER(h.pinyin)) = :plain OR la_unaccent(LOWER(h."hanViet")) = :plain
          OR la_unaccent(LOWER(h."meaningVi")) LIKE :like)`,
        { plain, like: `%${like(plain)}%` },
      )
      .orderBy(`CASE WHEN la_unaccent(LOWER(h.pinyin)) = :plain THEN 0 ELSE 1 END`)
      .take(30)
      .getMany();
    return rows.map(row => this.toHanzi(row));
  }

  async hanzi(char: string) {
    const repo = this.ds.getRepository(HanziCharacterEntity);
    const row = await repo.findOneBy({ char, isDeleted: false });
    if (!row) throw new NotFoundException('Chưa có dữ liệu cho chữ này');
    const [words, confusables] = await Promise.all([
      this.items()
        .createQueryBuilder('i')
        .where(`i.language = 'zh-Hans' AND i.kind = 'word' AND i.isDeleted = false`)
        .andWhere('i.ownerUserId IS NULL AND POSITION(:char IN i.key) > 0', { char })
        .orderBy('LENGTH(i.key)')
        .take(12)
        .getMany(),
      row.confusables?.length ? repo.findBy({ char: In(row.confusables), isDeleted: false }) : [],
    ]);
    return {
      ...this.toHanzi(row),
      words: words.map(item => this.toItem(item)),
      confusables: confusables.map(item => this.toHanzi(item)),
    };
  }

  async createCustomWord(userId: string, input: CustomWord): Promise<LearningItemEntity> {
    const key = input.word.trim();
    const repo = this.items();
    const language = hasHan(key) ? 'zh-Hans' : 'en';
    const existing = await repo.findOneBy({ ownerUserId: userId, key, isDeleted: false });
    const reading = toPinyin(key);
    const example = input.example?.trim();
    return repo.save({
      ...(existing ||
        repo.create({ ownerUserId: userId, key, language, kind: 'word', createdBy: userId })),
      reading,
      meaningVi: input.meaningVi.trim(),
      data: {
        ...(existing?.data || {}),
        note: input.note || undefined,
        // Có câu ví dụ thì thẻ ôn đục lỗ được từ này.
        examples: example
          ? [{ text: example, translation: input.exampleTranslation?.trim() || undefined }]
          : existing?.data?.examples,
      },
      searchText: buildSearchText({ key, reading, meaningVi: input.meaningVi }),
    });
  }

  /** Tìm trong toàn ứng dụng. */
  async searchAll(q: string) {
    const text = String(q || '').trim();
    const empty = {
      units: [],
      lessons: [],
      decks: [],
      grammar: [],
      stories: [],
      exams: [],
      words: [],
      pages: [],
    };
    if (text.length < 1) return empty;
    const pattern = `%${like(stripDiacritics(text))}%`;
    const run = (sql: string) => this.ds.query(sql, [pattern]);
    const [units, lessons, decks, grammar, stories, exams, words] = await Promise.all([
      run(`SELECT u.id, u.name AS title, c.name AS subtitle, '/learn/units/' || u.id || '/tips' AS href
           FROM learn_units u JOIN learn_courses c ON c.id = u."courseId"
           WHERE u."isDeleted" = false AND u.status = 'PUBLISHED' AND c."isDeleted" = false
             AND (la_unaccent(LOWER(u.name)) LIKE $1 OR la_unaccent(LOWER(COALESCE(u."canDo", ''))) LIKE $1)
           ORDER BY u."sortOrder" LIMIT 5`),
      run(`SELECT l.id, l.title, c.title AS subtitle, '/courses/' || c.slug || '/learn/' || l.id AS href
           FROM lessons l JOIN course_sections s ON s.id = l."courseSectionId" JOIN courses c ON c.id = s."courseId"
           WHERE l."isDeleted" = false AND c."isDeleted" = false AND la_unaccent(LOWER(l.title)) LIKE $1 LIMIT 5`),
      run(`SELECT id, title, NULL AS subtitle, '/vocabulary/' || slug AS href FROM vocabulary_decks
           WHERE "isDeleted" = false AND la_unaccent(LOWER(title)) LIKE $1 LIMIT 5`),
      run(`SELECT id, title, "meaningVi" AS subtitle, '/grammar/' || id AS href FROM grammar_structures
           WHERE "isDeleted" = false AND (la_unaccent(LOWER(title)) LIKE $1 OR la_unaccent(LOWER("meaningVi")) LIKE $1) LIMIT 5`),
      run(`SELECT id, title, "titleVi" AS subtitle, '/reading/' || id AS href FROM graded_stories
           WHERE "isDeleted" = false AND status = 'PUBLISHED'
             AND (la_unaccent(LOWER(title)) LIKE $1 OR la_unaccent(LOWER(COALESCE("titleVi", ''))) LIKE $1) LIMIT 5`),
      run(`SELECT id, title, NULL AS subtitle, '/practice/' || slug AS href FROM assessments
           WHERE "isDeleted" = false AND la_unaccent(LOWER(title)) LIKE $1 LIMIT 5`),
      this.search(text, undefined, 6),
    ]);
    const plain = stripDiacritics(text);
    return {
      units,
      lessons,
      decks,
      grammar,
      stories,
      exams,
      words: words.map((word: any) => ({
        id: word.id,
        title: word.text,
        subtitle: word.meaningVi,
        href: `/vocabulary/dictionary?q=${encodeURIComponent(word.text)}`,
      })),
      pages: PAGES.filter(page => stripDiacritics(page.title).includes(plain)),
    };
  }
}

const PAGES = [
  { id: 'learn', title: 'Học', href: '/learn' },
  { id: 'review', title: 'Ôn tập', href: '/review' },
  { id: 'practice', title: 'Luyện tập', href: '/practice' },
  { id: 'league', title: 'Giải đấu', href: '/league' },
  { id: 'quests', title: 'Nhiệm vụ', href: '/quests' },
  { id: 'shop', title: 'Cửa hàng', href: '/shop' },
  { id: 'friends', title: 'Bạn bè', href: '/friends' },
  { id: 'profile', title: 'Hồ sơ', href: '/profile' },
  { id: 'settings', title: 'Cài đặt', href: '/settings' },
];

/** Các dạng gốc có thể có của một từ tiếng Anh đang chia. */
export function baseForms(word: string): string[] {
  const forms = [word];
  if (/ies$/.test(word)) forms.push(word.replace(/ies$/, 'y'));
  if (/ied$/.test(word)) forms.push(word.replace(/ied$/, 'y'));
  if (/es$/.test(word)) forms.push(word.slice(0, -2));
  if (/s$/.test(word) && !/ss$/.test(word)) forms.push(word.slice(0, -1));
  for (const suffix of ['ed', 'ing', 'er', 'est']) {
    if (!word.endsWith(suffix) || word.length - suffix.length < 2) continue;
    const stem = word.slice(0, -suffix.length);
    forms.push(stem, `${stem}e`);
    if (/([a-z])\1$/.test(stem)) forms.push(stem.slice(0, -1));
  }
  return [...new Set(forms)];
}
