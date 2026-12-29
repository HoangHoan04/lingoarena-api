/** Địa chỉ trang của một từ: `ice cream` thành `ice-cream`, `o'clock` thành `oclock`. */
export const SLUG_SQL = (column: string) =>
  `trim(both '-' from regexp_replace(regexp_replace(lower(${column}), '[''’.]', '', 'g'), '[^a-z0-9]+', '-', 'g'))`;

export const wordSlug = (word: string) =>
  word
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * Một mục từ đủ kỹ để mở cho công cụ tìm kiếm: có phiên âm, nghĩa, trình độ, từ hai câu ví dụ có dịch,
 * và ít nhất một trong ba thứ: cụm từ hay đi kèm, giải nghĩa tiếng Việt, giải nghĩa tiếng Anh.
 */
export const GOOD_WORD_SQL = (v: string) => `(
  ${v}."isDeleted" = false
  AND ${v}.headword ~ '^[A-Za-z][A-Za-z'' .-]*$'
  AND coalesce(nullif(trim(${v}."ipaUk"), ''), nullif(trim(${v}."ipaUs"), '')) IS NOT NULL
  AND trim(${v}."meaningVi") <> ''
  AND ${v}."cefrLevel" IS NOT NULL
  AND (
    SELECT count(*) FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(${v}."examplesJson") = 'array' THEN ${v}."examplesJson" ELSE '[]'::jsonb END
    ) e WHERE coalesce(e->>'sentence', '') <> '' AND coalesce(e->>'translation', '') <> ''
  ) >= 2
  AND (
    coalesce(trim(${v}."definitionVi"), '') <> ''
    OR coalesce(trim(${v}."definitionEn"), '') <> ''
    OR (jsonb_typeof(${v}."collocationsJson") = 'array' AND jsonb_array_length(${v}."collocationsJson") > 0)
  )
)`;
