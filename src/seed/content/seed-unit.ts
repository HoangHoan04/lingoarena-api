import { DataSource } from 'typeorm';
import { toPinyin } from '../../modules/lexicon/service';
import { CourseBuilderService, LibraryService } from '../../modules/studio/service';
import { buildLessons } from './builder';
import { SeedCourse, SeedUnit } from './types';
import { HANZI } from './zh-hsk1';

export type SeedServices = {
  ds: DataSource;
  builder: CourseBuilderService;
  library: LibraryService;
};
export type SeedOrigin = { source: string; license: string };

const compact = (text: string) => text.replace(/\s+/g, '');

/**
 * Nhập từ, câu (và chữ Hán) của các đơn vị vào kho mục kiến thức.
 * `keepExisting`: mục đã có thì để nguyên, không ghi đè nghĩa hay chỗ quản trị viên đã sửa.
 */
export async function importUnitItems(
  { ds, library }: SeedServices,
  seed: Pick<SeedCourse, 'toLang'>,
  units: SeedUnit[],
  level: string,
  origin: SeedOrigin,
  user: any,
  { keepExisting = false } = {},
) {
  const isEnglish = seed.toLang === 'en';
  const rows: Record<string, any>[] = [];
  for (const unit of units) {
    for (const [key, ipa, vi, pos] of unit.words) {
      const sample = unit.sentences.find(([text]) =>
        compact(text).toLowerCase().includes(compact(key).toLowerCase()),
      );
      const text = sample && (isEnglish ? sample[0] : compact(sample[0]));
      rows.push({
        kind: 'word',
        key,
        data: {
          ...(isEnglish ? { ipa } : { pinyin: toPinyin(key) }),
          pos,
          examples: text ? [{ text, reading: toPinyin(text), translation: sample[1] }] : [],
        },
        translations: { vi },
      });
    }
    for (const [text, vi] of unit.sentences) {
      const key = isEnglish ? text : compact(text);
      rows.push({ kind: 'sentence', key, translations: { vi } });
    }
  }
  if (!isEnglish) {
    for (const [key, vi, hanViet, strokes, radical, components, confusables] of HANZI) {
      rows.push({
        kind: 'char',
        key,
        data: { hanViet, strokes, radical, components, confusables },
        translations: { vi },
      });
    }
  }
  const known = new Set<string>();
  if (keepExisting) {
    const old = await ds.query(
      `SELECT kind || ':' || key AS id FROM learning_items
       WHERE language = $1 AND key = ANY($2) AND "isDeleted" = false AND "ownerUserId" IS NULL`,
      [seed.toLang, rows.map(row => row.key)],
    );
    for (const row of old) known.add(row.id);
  }
  const fresh = rows.filter(row => !known.has(`${row.kind}:${row.key}`));
  if (!fresh.length) return;
  const common = { language: seed.toLang, level, ...origin };
  const imported = await library.importItems(
    fresh.map(row => ({ ...common, ...row })),
    user,
  );
  if (imported.errors.length) throw new Error(JSON.stringify(imported.errors.slice(0, 5)));
}

/** Tạo một đơn vị cùng các bài sinh từ nội dung soạn sẵn; trả về mã đơn vị và số câu. */
export async function seedUnit(
  { ds, builder }: SeedServices,
  seed: Pick<SeedCourse, 'toLang'>,
  unit: SeedUnit,
  sectionId: string,
  user: any,
) {
  const itemRows = await ds.query(
    `SELECT id, key FROM learning_items WHERE language = $1 AND kind = 'word' AND "isDeleted" = false
       AND "ownerUserId" IS NULL AND key = ANY($2)`,
    [seed.toLang, unit.words.map(word => word[0])],
  );
  const itemId = new Map<string, string>(itemRows.map((row: any) => [row.key, row.id]));
  const { id: unitId } = await builder.saveUnit(
    {
      sectionId,
      name: unit.name,
      canDo: unit.canDo,
      grammarTip: { blocks: unit.tips },
      itemIds: unit.words.map(word => itemId.get(word[0])),
    },
    user,
  );
  let count = 0;
  for (const lesson of buildLessons(seed, unit)) {
    const { id: lessonId } = await builder.saveLesson({ ...lesson, unitId }, user);
    for (const { words, ...exercise } of lesson.exercises) {
      await builder.saveExercise(
        { ...exercise, lessonId, itemIds: words.map(word => itemId.get(word)) },
        user,
      );
      count++;
    }
  }
  return { unitId: unitId as string, count };
}
