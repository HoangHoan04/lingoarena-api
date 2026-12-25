import { pinyin } from 'pinyin-pro';
import { hasHan, stripDiacritics } from '../../exercise/core';

/** Pinyin có dấu, tách theo âm tiết. Trả undefined khi không có chữ Hán. */
export function toPinyin(text: string): string | undefined {
  if (!hasHan(text)) return undefined;
  return pinyin(text.replace(/\s+/g, ''), { nonZh: 'consecutive' })
    .replace(/\s+([，。！？、,.!?])/g, '$1')
    .trim();
}

/** Chuỗi tìm kiếm không dấu cho một mục: chữ, phiên âm (liền và rời), nghĩa. */
export function buildSearchText(input: {
  key: string;
  reading?: string;
  meaningVi?: string;
  meaningEn?: string;
  hanViet?: string;
}): string {
  const reading = stripDiacritics(input.reading || '');
  return [
    stripDiacritics(input.key),
    reading,
    reading.replace(/\s+/g, ''),
    stripDiacritics(input.hanViet || ''),
    stripDiacritics(input.meaningVi || ''),
    stripDiacritics(input.meaningEn || ''),
  ]
    .filter(Boolean)
    .join(' | ');
}
