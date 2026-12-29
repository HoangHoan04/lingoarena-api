import { enumData } from '../../common/enums/base.enum';
import { normalizeHeadword } from '../../modules/vocabulary/helpers/vocab.helper';
import { ContentBatch } from './types';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const PARTS = Object.values(enumData.PART_OF_SPEECH).map(item => item.code as string);
const MAX_ABOVE_LEVEL = 0.1;
const MAX_SAME_ANSWER = 0.4;

export type BatchIssue = { code: string; item: string; message: string };
export type ValidationResult = { errors: BatchIssue[]; warnings: BatchIssue[] };

const wordKey = (word: string, pos: string) => `${normalizeHeadword(word)}|${pos}`;
const tokens = (text: string) => text.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) || [];

/** Các dạng gốc có thể có của một từ tiếng Anh đã chia. */
export function baseForms(word: string): string[] {
  const forms = [word];
  const add = (suffix: string, ...endings: string[]) => {
    if (!word.endsWith(suffix) || word.length - suffix.length < 2) return;
    const stem = word.slice(0, -suffix.length);
    forms.push(...endings.map(ending => stem + ending));
    if (/([bdglmnprt])\1$/.test(stem)) forms.push(stem.slice(0, -1));
  };
  add("'s", '');
  add('ies', 'y');
  add('es', '', 'e');
  add('s', '');
  add('ied', 'y');
  add('ed', '', 'e');
  add('ying', 'ie');
  add('ing', '', 'e');
  add('ier', 'y');
  add('iest', 'y');
  add('er', '', 'e');
  add('est', '', 'e');
  add('ly', '');
  return forms;
}

/** Cấp độ thấp nhất của từng từ, lấy từ chính các lô từ vựng. */
function levelIndex(batches: ContentBatch[]) {
  const levels = new Map<string, number>();
  for (const batch of batches) {
    if (batch.kind !== 'vocabulary') continue;
    for (const row of batch.items) {
      for (const part of normalizeHeadword(row.headword).split(' ')) {
        const level = LEVELS.indexOf(row.cefrLevel);
        if (!(levels.get(part) <= level)) levels.set(part, level);
      }
    }
  }
  return levels;
}

/** Kiểm cả bộ lô trước khi nạp. Có lỗi thì không nạp lô nào. */
export function validateBatches(batches: ContentBatch[]): ValidationResult {
  const errors: BatchIssue[] = [];
  const warnings: BatchIssue[] = [];
  const codes = new Set<string>();
  const words = new Set<string>();
  const headwords = new Set<string>();
  const slugs = new Set<string>();
  const names = new Set<string>();
  const levels = levelIndex(batches);

  for (const batch of batches) {
    if (batch.kind !== 'vocabulary') continue;
    for (const row of batch.items) headwords.add(normalizeHeadword(row.headword));
  }

  for (const batch of batches) {
    const fail = (item: string, message: string) =>
      errors.push({ code: batch.code, item, message });
    const need = (item: string, fields: Record<string, unknown>) => {
      for (const [name, value] of Object.entries(fields)) {
        if (!String(value ?? '').trim()) fail(item, `Thiếu ${name}`);
      }
    };
    const unique = (seen: Set<string>, key: string, item: string) => {
      if (seen.has(key)) fail(item, `Trùng "${key}"`);
      seen.add(key);
    };
    /** Bài đọc dùng quá nhiều từ cao hơn cấp độ thì cảnh báo để người soạn đọc lại. */
    const readable = (item: string, text: string, level: string, own: string[] = []) => {
      const limit = LEVELS.indexOf(level);
      const known = new Set(own.flatMap(tokens));
      const all = tokens(text);
      const hard = all.filter(token => {
        const forms = baseForms(token);
        if (forms.some(form => known.has(form))) return false;
        const found = forms.map(form => levels.get(form)).filter(value => value !== undefined);
        return found.length > 0 && Math.min(...found) > limit;
      });
      if (hard.length > all.length * MAX_ABOVE_LEVEL) {
        warnings.push({
          code: batch.code,
          item,
          message: `Nhiều từ trên ${level}: ${[...new Set(hard)].join(', ')}`,
        });
      }
    };

    need('lô', {
      mã: batch.code,
      tên: batch.title,
      nguồn: batch.source,
      'giấy phép': batch.license,
    });
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(batch.code)) fail('lô', 'Mã lô không hợp lệ');
    unique(codes, batch.code, 'lô');
    if (!LEVELS.includes(batch.level)) fail('lô', 'Cấp độ không hợp lệ');
    if (!batch.items?.length) fail('lô', 'Lô rỗng');

    if (batch.kind === 'vocabulary') {
      for (const row of batch.items) {
        const key = wordKey(row.headword, row.partOfSpeech);
        need(key, { từ: row.headword, 'nghĩa tiếng Việt': row.meaningVi });
        unique(words, key, key);
        if (!PARTS.includes(row.partOfSpeech)) fail(key, `Từ loại lạ: ${row.partOfSpeech}`);
        if (!LEVELS.includes(row.cefrLevel)) fail(key, 'Cấp độ không hợp lệ');
        for (const example of row.examples || []) {
          need(key, { 'câu ví dụ': example.sentence, 'nghĩa câu ví dụ': example.translation });
        }
        for (const entry of row.collocations || []) {
          need(key, { 'cụm từ': entry.collocation, 'nghĩa cụm từ': entry.meaningVi });
        }
      }
    } else if (batch.kind === 'deck') {
      for (const deck of batch.items) {
        need(deck.slug, { 'đường dẫn': deck.slug, 'tên bộ': deck.title });
        unique(slugs, `deck:${deck.slug}`, deck.slug);
        if (!deck.words.length) fail(deck.slug, 'Bộ từ rỗng');
        const inDeck = new Set<string>();
        for (const [word, pos] of deck.words) unique(inDeck, wordKey(word, pos), deck.slug);
      }
    } else if (batch.kind === 'grammar') {
      for (const topic of batch.items) {
        need(topic.slug, { 'đường dẫn': topic.slug, tên: topic.title, 'mô tả': topic.description });
        unique(slugs, `grammar:${topic.slug}`, topic.slug);
        if (!topic.structures.length) fail(topic.slug, 'Chưa có cấu trúc nào');
        for (const row of topic.structures) {
          need(`${topic.slug} · ${row.title}`, {
            tên: row.title,
            'công thức': row.formula,
            nghĩa: row.meaningVi,
            'cách dùng': row.usageContent,
          });
          const good = row.examples.filter(item => !item.isNegativeExample);
          if (good.length < 2) fail(`${topic.slug} · ${row.title}`, 'Cần ít nhất 2 ví dụ đúng');
          for (const item of row.examples) {
            need(`${topic.slug} · ${row.title}`, {
              'câu ví dụ': item.sentence,
              'nghĩa câu ví dụ': item.translation,
            });
            if (item.isNegativeExample && !item.explanation) {
              fail(
                `${topic.slug} · ${row.title}`,
                `Ví dụ sai chưa có giải thích: ${item.sentence}`,
              );
            }
          }
        }
      }
    } else if (batch.kind === 'story') {
      for (const story of batch.items) {
        need(story.title, { tên: story.title, 'tên tiếng Việt': story.titleVi });
        unique(names, `story:${story.title}`, story.title);
        if (batch.license.startsWith('CC') && !story.credit) fail(story.title, 'Thiếu tên tác giả');
        if (!story.pages.length) fail(story.title, 'Truyện chưa có trang');
        for (const page of story.pages) {
          if (!page.sentences.length) fail(story.title, 'Có trang rỗng');
          for (const line of page.sentences) {
            need(story.title, { câu: line.text, 'nghĩa của câu': line.translation });
          }
        }
        for (const item of story.questions) {
          const right = item.options.filter(option => option.correct).length;
          const texts = new Set(item.options.map(option => option.text));
          if (right !== 1 || item.options.length < 3 || texts.size !== item.options.length) {
            fail(story.title, `Câu hỏi sai dạng: ${item.question}`);
          }
        }
        for (const word of story.words) {
          if (!headwords.has(normalizeHeadword(word)))
            fail(story.title, `Từ không có trong từ điển: ${word}`);
        }
        const text = story.pages.flatMap(page => page.sentences.map(line => line.text)).join(' ');
        readable(story.title, text, story.level, story.words);
      }
    } else if (batch.kind === 'exam') {
      need('lô', { 'mã kỳ thi': batch.exam, 'kỹ năng': batch.skill?.code });
      for (const test of batch.items) {
        need(test.slug, { 'đường dẫn': test.slug, tên: test.title, 'mô tả': test.description });
        unique(slugs, `exam:${test.slug}`, test.slug);
        if (!(test.durationSeconds > 0)) fail(test.slug, 'Thiếu thời gian làm bài');
        const places = [0, 0, 0, 0];
        const counts = new Map(batch.parts.map(part => [part.code, 0]));
        let number = 0;
        for (const group of test.groups) {
          if (!counts.has(group.part)) fail(test.slug, `Phần lạ: ${group.part}`);
          counts.set(group.part, counts.get(group.part) + group.questions.length);
          if (group.passage) need(test.slug, { 'tên bài đọc': group.title });
          for (const row of group.questions) {
            number++;
            const item = `${test.slug} câu ${number}`;
            need(item, { 'câu hỏi': row.prompt, 'giải thích': row.explanation });
            const texts = new Set(row.options.map(text => text.trim().toLowerCase()));
            if (row.options.length !== 4 || texts.size !== 4 || texts.has('')) {
              fail(item, 'Cần đúng 4 lựa chọn khác nhau');
            }
            if (!row.options[row.answer]) fail(item, 'Đáp án nằm ngoài các lựa chọn');
            else places[row.answer]++;
          }
        }
        for (const part of batch.parts) {
          if (counts.get(part.code) !== part.questionCount) {
            fail(
              test.slug,
              `${part.name} có ${counts.get(part.code)} câu, cần ${part.questionCount}`,
            );
          }
        }
        if (number >= 20 && Math.max(...places) > number * MAX_SAME_ANSWER) {
          warnings.push({
            code: batch.code,
            item: test.slug,
            message: `Đáp án dồn vào một vị trí: ${places.join('/')}`,
          });
        }
      }
    } else {
      for (const unit of batch.items) {
        need(unit.name, { tên: unit.name, 'mục tiêu': unit.canDo });
        unique(names, `unit:${unit.name}`, unit.name);
        if (unit.words.length !== 8) fail(unit.name, 'Mỗi đơn vị cần đúng 8 từ');
        if (unit.sentences.length < 4) fail(unit.name, 'Mỗi đơn vị cần ít nhất 4 câu');
        for (const column of [0, 2]) {
          const values = new Set(unit.words.map(word => word[column]));
          if (values.size !== unit.words.length) fail(unit.name, 'Có hai từ trùng chữ hoặc nghĩa');
        }
        for (const word of unit.words) {
          need(unit.name, { từ: word[0], 'phiên âm': word[1], nghĩa: word[2], 'từ loại': word[3] });
        }
        for (const [text, right, wrong, why] of unit.gaps) {
          if (!text.includes('___')) fail(unit.name, `Câu điền không có chỗ trống: ${text}`);
          if (!right || !wrong.length || wrong.includes(right) || !why) {
            fail(unit.name, `Đáp án sai dạng: ${text}`);
          }
        }
        for (const [afterLine, question, right, wrong] of unit.story?.questions || []) {
          if (afterLine >= unit.story.lines.length || wrong.includes(right) || !wrong.length) {
            fail(unit.name, `Câu hỏi truyện sai dạng: ${question}`);
          }
        }
        const text = [
          ...unit.sentences.map(row => row[0]),
          ...(unit.story?.lines || []).map(row => row[1]),
        ].join(' ');
        readable(
          unit.name,
          text,
          batch.level,
          unit.words.map(word => word[0]),
        );
      }
    }
  }

  for (const batch of batches) {
    if (batch.kind !== 'deck') continue;
    for (const deck of batch.items) {
      for (const [word, pos] of deck.words) {
        if (!words.has(wordKey(word, pos))) {
          errors.push({
            code: batch.code,
            item: deck.slug,
            message: `Từ không có trong từ điển: ${word} (${pos})`,
          });
        }
      }
    }
  }
  return { errors, warnings };
}
