import { hasHan, looksVietnamese, tokenize } from './text';
import { CHOICE_TYPES, Exercise, ExerciseType, Lang, Option, Text, TILE_TYPES } from './types';

export type EditorExercise = {
  id: string;
  type: string;
  payload: Record<string, any>;
  itemIds?: string[];
  difficulty?: number;
  hint?: string | null;
  explanationVi?: string | null;
};

export type CompileContext = {
  toLang: Lang;
  /** Phiên âm cho chữ Hán (pinyin có dấu). */
  reading?: (text: string) => string | undefined;
  /** Đường dẫn âm thanh đã duyệt cho câu này. */
  audio?: (text: string, lang: Lang) => string | undefined;
  hanzi?: (char: string) => { pinyin: string; meaningVi?: string; hanViet?: string } | undefined;
};

export type Issue = { path: string; message: string };

const KEYS = 'ABCDEFGHIJ';
/** Dạng có đề bằng tiếng Việt khi không đoán được từ chữ viết. */
const VI_PROMPT = ['E03', 'E05', 'E16', 'E17', 'E18', 'E20'];
const GUIDE: Record<string, string> = { OUTLINE: 'outline', FIRST_STROKE: 'box', NONE: 'memory' };

const filled = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);

function checkOptions(options: unknown, path: string, issues: Issue[]) {
  const items = list(options);
  if (items.length < 2) issues.push({ path, message: 'Cần ít nhất 2 lựa chọn' });
  if (items.length > KEYS.length) issues.push({ path, message: 'Tối đa 10 lựa chọn' });
  const right = items.filter(item => item?.correct === true).length;
  if (right !== 1) issues.push({ path, message: 'Cần đúng 1 đáp án đúng' });
  const seen = new Set<string>();
  items.forEach((item, i) => {
    if (
      !filled(item?.text) &&
      !filled(item?.imageUrl) &&
      !filled(item?.icon) &&
      !filled(item?.audioUrl)
    ) {
      issues.push({ path: `${path}.${i}`, message: 'Lựa chọn đang trống' });
    }
    const text = String(item?.text || '')
      .trim()
      .toLowerCase();
    if (text && seen.has(text))
      issues.push({ path: `${path}.${i}.text`, message: 'Lựa chọn bị trùng' });
    seen.add(text);
  });
}

/** Kiểm tra payload dạng soạn. Trả danh sách lỗi; rỗng là hợp lệ. */
export function validatePayload(type: string, payload: Record<string, any>): Issue[] {
  const issues: Issue[] = [];
  const p = payload && typeof payload === 'object' ? payload : {};
  const needPrompt = () => {
    if (!filled(p.prompt)) issues.push({ path: 'prompt', message: 'Thiếu đề bài' });
  };
  const needAccepted = () => {
    if (!list(p.acceptedAnswers).some(filled)) {
      issues.push({ path: 'acceptedAnswers', message: 'Cần ít nhất 1 đáp án chấp nhận' });
    }
  };

  if (type === 'E08') {
    needPrompt();
    if (filled(p.prompt) && !/_{2,}/.test(p.prompt)) {
      issues.push({ path: 'prompt', message: 'Đề cần có chỗ trống "___"' });
    }
    if (p.mode === 'type') needAccepted();
    else checkOptions(p.options, 'options', issues);
  } else if (type === 'E12') {
    if (!filled(p.prompt) && !list(p.dialogue).length) {
      issues.push({ path: 'dialogue', message: 'Thiếu lời thoại' });
    }
    checkOptions(p.options, 'options', issues);
  } else if (CHOICE_TYPES.includes(type)) {
    needPrompt();
    checkOptions(p.options, 'options', issues);
  } else if (TILE_TYPES.includes(type)) {
    if (type === 'E17' && !filled(p.target)) {
      issues.push({ path: 'target', message: 'Thiếu chữ cần ghép' });
    }
    needPrompt();
    needAccepted();
  } else if (type === 'E05' || type === 'E07') {
    needPrompt();
    needAccepted();
  } else if (type === 'E10' || type === 'E11') {
    needPrompt();
  } else if (type === 'E20') {
    needPrompt();
    if (p.minWords && p.maxWords && Number(p.minWords) > Number(p.maxWords)) {
      issues.push({ path: 'maxWords', message: 'Số từ tối đa phải lớn hơn tối thiểu' });
    }
  } else if (type === 'E09') {
    const pairs = list(p.pairs);
    if (pairs.length < 2) issues.push({ path: 'pairs', message: 'Cần ít nhất 2 cặp' });
    pairs.forEach((pair, i) => {
      if (!filled(pair?.left) || !filled(pair?.right)) {
        issues.push({ path: `pairs.${i}`, message: 'Cặp chưa đủ hai vế' });
      }
    });
    for (const side of ['left', 'right']) {
      const values = pairs.map(pair => String(pair?.[side] || '').trim());
      if (new Set(values).size !== values.length) {
        issues.push({ path: 'pairs', message: `Vế ${side === 'left' ? 'trái' : 'phải'} bị trùng` });
      }
    }
  } else if (type === 'E13') {
    if (!filled(p.title)) issues.push({ path: 'title', message: 'Thiếu tên truyện' });
    if (list(p.lines).length < 2)
      issues.push({ path: 'lines', message: 'Cần ít nhất 2 câu thoại' });
    if (!list(p.questions).length)
      issues.push({ path: 'questions', message: 'Cần ít nhất 1 câu hỏi' });
    list(p.questions).forEach((q, i) => {
      if (!filled(q?.prompt))
        issues.push({ path: `questions.${i}.prompt`, message: 'Thiếu câu hỏi' });
      if (!(Number(q?.afterLine) >= 0 && Number(q?.afterLine) < list(p.lines).length)) {
        issues.push({ path: `questions.${i}.afterLine`, message: 'Vị trí câu hỏi không hợp lệ' });
      }
      checkOptions(q?.options, `questions.${i}.options`, issues);
    });
  } else if (type === 'E16') {
    if (!filled(p.char) || !hasHan(p.char) || [...p.char].length !== 1) {
      issues.push({ path: 'char', message: 'Cần đúng 1 chữ Hán' });
    }
  } else {
    issues.push({ path: 'type', message: 'Dạng bài không tồn tại' });
  }
  return issues;
}

const clean = <T extends Record<string, any>>(value: T): T =>
  Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ) as T;

function langOf(text: string, fallback: Lang): Lang {
  if (hasHan(text)) return 'zh-Hans';
  if (looksVietnamese(text)) return 'vi';
  return fallback;
}

function toText(raw: Record<string, any>, text: string, fallback: Lang, ctx: CompileContext): Text {
  const lang = (raw.lang as Lang) || langOf(text, fallback);
  const spoken = raw.ttsText || text.replace(/\s+(?=[\u3400-\u9fff])/g, '');
  return clean({
    text,
    lang,
    reading: raw.reading || (lang === 'zh-Hans' ? ctx.reading?.(text) : undefined),
    translation: raw.translation,
    audioUrl: raw.audioUrl || raw.audio?.url || ctx.audio?.(spoken, lang),
    ttsText: lang === 'vi' ? undefined : spoken,
    imageUrl: raw.imageUrl,
  });
}

function toOptions(raw: any[], ctx: CompileContext): { options: Option[]; correctKey: string } {
  const options = raw.map((item, i) =>
    clean({
      key: KEYS[i],
      text: item.text,
      reading: item.reading || (hasHan(item.text || '') ? ctx.reading?.(item.text) : undefined),
      imageUrl: item.imageUrl,
      icon: item.icon,
      audioUrl: item.audioUrl,
      ttsText: item.ttsText,
      reaction: item.reaction,
    }),
  );
  return { options, correctKey: KEYS[raw.findIndex(item => item.correct === true)] };
}

/** Biên dịch payload dạng soạn sang payload người học (docs/api-2.0.md, mục A3). */
export function compileExercise(source: EditorExercise, ctx: CompileContext): Exercise {
  const { type, payload: p } = source;
  const fallback: Lang = VI_PROMPT.includes(type) ? 'vi' : ctx.toLang;
  const base = clean({
    prompt: toText(p, String(p.prompt || p.char || p.title || ''), fallback, ctx),
    hint: source.hint || undefined,
    explanation: source.explanationVi || undefined,
    glosses: p.glosses,
  });
  let rest: Record<string, any> = {};

  if (type === 'E08' && p.mode === 'type') {
    rest = { mode: 'type', acceptedAnswers: withPinyin(p.acceptedAnswers, ctx) };
  } else if (type === 'E12') {
    const dialogue = list(p.dialogue).length
      ? p.dialogue
      : [{ speaker: 'A', text: p.prompt, translation: p.translation, audioUrl: p.audioUrl }];
    rest = {
      dialogue: dialogue.map((line: any) => ({
        ...toText(line, line.text, ctx.toLang, ctx),
        speaker: line.speaker || 'A',
      })),
      ...toOptions(p.options, ctx),
    };
    if (!p.prompt) base.prompt = { text: 'Chọn câu đáp phù hợp', lang: 'vi' };
  } else if (CHOICE_TYPES.includes(type)) {
    rest = toOptions(p.options, ctx);
    if (type === 'E08') rest.mode = 'choice';
    if (type === 'E19') rest = { mode: p.mode || 'ipa', syllables: p.syllables, ...rest };
  } else if (TILE_TYPES.includes(type)) {
    const accepted: string[] = p.acceptedAnswers.filter(filled);
    const words = tokenize(accepted[0]);
    const extra = list(p.distractors).filter(filled);
    const chinese = hasHan(accepted[0]);
    const tiles = [...words, ...extra].map((text, i) =>
      clean({
        key: `t${i}`,
        text,
        reading: hasHan(text) && type !== 'E17' ? ctx.reading?.(text) : undefined,
      }),
    );
    rest = { tiles, acceptedAnswers: accepted, joiner: chinese ? '' : ' ' };
    if (type === 'E17') rest = { target: p.target, given: list(p.given), ...rest };
  } else if (type === 'E05') {
    rest = {
      targetLang: langOf(p.acceptedAnswers[0], ctx.toLang),
      acceptedAnswers: withPinyin(p.acceptedAnswers, ctx),
      aiFallback: p.aiFallback !== false,
      allowTypo: p.allowTypo !== false,
    };
  } else if (type === 'E07') {
    rest = {
      acceptedAnswers: withPinyin(p.acceptedAnswers, ctx),
      allowTypo: p.allowTypo !== false,
    };
  } else if (type === 'E09') {
    rest = {
      pairs: p.pairs.map((pair: any, i: number) =>
        clean({
          key: `p${i}`,
          left: pair.left,
          right: pair.right,
          leftReading:
            pair.leftReading ||
            (hasHan(pair.left) && looksLikeMeaning(pair.right)
              ? ctx.reading?.(pair.left)
              : undefined),
        }),
      ),
      timeLimitSec: Number(p.timeLimitSec) || 60,
    };
    if (!p.prompt) base.prompt = { text: 'Ghép các cặp tương ứng', lang: 'vi' };
  } else if (type === 'E10') {
    rest = { passScore: Number(p.passScore) || 60 };
  } else if (type === 'E11') {
    rest = {
      sampleAnswers: list(p.sampleAnswers).length ? p.sampleAnswers : list(p.acceptedAnswers),
      maxSeconds: Number(p.maxSeconds) || 30,
    };
  } else if (type === 'E13') {
    base.prompt = { text: p.title, lang: langOf(p.title, ctx.toLang) };
    rest = {
      title: p.title,
      lines: p.lines.map((line: any) => ({
        ...toText(line, line.text, ctx.toLang, ctx),
        speaker: line.speaker || '',
      })),
      questions: p.questions.map((q: any) =>
        clean({
          afterLine: Number(q.afterLine),
          question: q.prompt,
          explanation: q.explanation,
          ...toOptions(q.options, ctx),
        }),
      ),
    };
  } else if (type === 'E16') {
    const info = ctx.hanzi?.(p.char);
    base.prompt = { text: p.prompt || `Viết chữ ${p.char}`, lang: 'vi' };
    rest = clean({
      char: p.char,
      pinyin: p.pinyin || info?.pinyin || ctx.reading?.(p.char) || '',
      meaningVi: p.meaningVi || info?.meaningVi || '',
      hanViet: p.hanViet || info?.hanViet,
      guide: GUIDE[p.assist] || 'outline',
      hintAfterMisses: Number(p.hintAfterMisses) || 3,
    });
  } else if (type === 'E20') {
    rest = {
      points: list(p.points).filter(filled),
      minWords: Number(p.minWords) || 30,
      maxWords: Number(p.maxWords) || 120,
    };
  }

  return {
    id: source.id,
    type: type as ExerciseType,
    itemIds: source.itemIds || [],
    difficulty: source.difficulty || 1,
    payload: { ...base, ...rest },
  };
}

/** Cặp chữ ↔ pinyin thì không được gợi ý pinyin ở vế trái. */
function looksLikeMeaning(right: string): boolean {
  return (
    !/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(right) || right.includes(' ') || /[ạảãăâđêôơư]/.test(right)
  );
}

function withPinyin(accepted: string[], ctx: CompileContext): string[] {
  const answers = accepted.filter(filled);
  const pinyin = answers
    .filter(hasHan)
    .map(text => ctx.reading?.(text))
    .filter(Boolean) as string[];
  return [...new Set([...answers, ...pinyin])];
}

/** Xáo lựa chọn và ô chữ cho một lượt học. `random` để test cố định được kết quả. */
export function shuffleExercise(exercise: Exercise, random: () => number = Math.random): Exercise {
  const mix = <T>(items: T[]): T[] => {
    const next = [...items];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    return next;
  };
  const payload = { ...exercise.payload };
  // Trọng âm: thứ tự âm tiết là một phần của câu hỏi.
  const keepOrder =
    exercise.type === 'E14' || (exercise.type === 'E19' && payload.mode === 'stress');
  if (payload.options && !keepOrder) payload.options = mix(payload.options);
  if (payload.tiles) payload.tiles = mix(payload.tiles);
  if (exercise.type === 'E13') {
    payload.questions = payload.questions.map((q: any) => ({ ...q, options: mix(q.options) }));
  }
  return { ...exercise, payload };
}

/** Bỏ đáp án khỏi payload (dùng cho bài xếp lớp). */
export function withoutAnswers(exercise: Exercise): Exercise {
  const { correctKey, acceptedAnswers, explanation, hint, sampleAnswers, ...payload } =
    exercise.payload;
  if (payload.questions) {
    payload.questions = payload.questions.map(
      ({ correctKey: _key, explanation: _ex, ...q }: any) => q,
    );
  }
  return { ...exercise, payload };
}
