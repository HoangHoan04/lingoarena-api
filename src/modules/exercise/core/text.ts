/** Chuẩn hóa văn bản để so đáp án. Không phụ thuộc thư viện nào để client chép dùng được. */

const HAN = /[\u3400-\u9fff]/;
const VIETNAMESE = /[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]/i;
const PUNCTUATION = /[\p{P}\p{S}]/gu;

const CONTRACTIONS: [RegExp, string][] = [
  [/\bcan't\b/g, 'cannot'],
  [/\bcan not\b/g, 'cannot'],
  [/\bwon't\b/g, 'will not'],
  [/\blet's\b/g, 'let us'],
  [/n't\b/g, ' not'],
  [/\b(i)'m\b/g, '$1 am'],
  [/\b(you|we|they)'re\b/g, '$1 are'],
  [/\b(he|she|it|that|what|where|who|how|there|here)'s\b/g, '$1 is'],
  [/\b(i|you|we|they)'ve\b/g, '$1 have'],
  [/\b(i|you|he|she|it|we|they)'ll\b/g, '$1 will'],
];

export function hasHan(text: string): boolean {
  return HAN.test(text || '');
}

export function looksVietnamese(text: string): boolean {
  return VIETNAMESE.test(text || '');
}

/** Bỏ dấu câu, hoa thường, khoảng trắng thừa; khai triển dạng rút gọn tiếng Anh. */
export function normalizeText(raw: unknown): string {
  let text = String(raw ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .trim();
  for (const [pattern, replacement] of CONTRACTIONS) text = text.replace(pattern, replacement);
  text = text.replace(PUNCTUATION, ' ').replace(/\s+/g, ' ').trim();
  return hasHan(text) ? text.replace(/\s+/g, '') : text;
}

/** Bỏ dấu tiếng Việt và thanh điệu pinyin, dùng cho tìm kiếm. */
export function stripDiacritics(raw: unknown): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const TONE_MARKS: Record<string, string> = {
  '\u0304': '1',
  '\u0301': '2',
  '\u030c': '3',
  '\u0300': '4',
};

/**
 * Đưa pinyin về dạng so sánh được: chữ cái không thanh + chuỗi thanh theo thứ tự.
 * `nǐ hǎo`, `ni3 hao3`, `ni3hao3` cho cùng một kết quả; thanh nhẹ không ghi.
 */
export function pinyinKey(raw: unknown): { letters: string; tones: string } {
  const text = String(raw ?? '')
    .toLowerCase()
    .replace(/u:/g, 'v')
    .normalize('NFD');
  let letters = '';
  let tones = '';
  for (const ch of text) {
    if (TONE_MARKS[ch]) tones += TONE_MARKS[ch];
    else if (ch === '\u0308') letters = letters.replace(/u$/, 'v');
    else if (ch >= '1' && ch <= '4') tones += ch;
    else if (ch >= 'a' && ch <= 'z') letters += ch;
  }
  return { letters, tones };
}

export function samePinyin(a: string, b: string): boolean {
  const x = pinyinKey(a);
  const y = pinyinKey(b);
  return Boolean(x.letters) && x.letters === y.letters && x.tones === y.tones;
}

/** Khoảng cách Damerau–Levenshtein (đổi chỗ hai chữ cạnh nhau tính một lỗi). */
export function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

/** Lỗi gõ nhẹ: mỗi từ sai tối đa một ký tự và từ đó dài từ 4 chữ. Không áp dụng cho chữ Hán. */
export function isTypo(answer: string, expected: string): boolean {
  if (hasHan(answer) || hasHan(expected)) return false;
  const a = answer.split(' ');
  const b = expected.split(' ');
  if (a.length !== b.length) return false;
  let typos = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    if (b[i].length < 4 || editDistance(a[i], b[i]) > 1) return false;
    typos++;
  }
  return typos > 0 && typos <= Math.max(1, Math.floor(b.length / 4));
}

/** Tách một câu thành ô chữ. Tiếng Trung: tách theo khoảng trắng, nếu không có thì từng chữ. */
export function tokenize(text: string): string[] {
  const clean = String(text || '').trim();
  if (hasHan(clean)) {
    const parts = clean.split(/\s+/).flatMap(part => part.replace(PUNCTUATION, ' ').split(' '));
    const words = parts.filter(Boolean);
    return words.length > 1 ? words : [...(words[0] || '')];
  }
  return clean
    .split(/\s+/)
    .map(word => word.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, ''))
    .filter(Boolean);
}
