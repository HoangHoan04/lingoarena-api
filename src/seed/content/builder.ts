import { hasHan, tokenize } from '../../modules/exercise/core';
import { toPinyin } from '../../modules/lexicon/service/reading';
import { HANZI } from './zh-hsk1';
import { SeedCourse, SeedUnit, SeedWord } from './types';

export type DraftExercise = {
  type: string;
  payload: Record<string, any>;
  /** Từ được luyện trong câu. */
  words: string[];
  difficulty?: number;
  explanationVi?: string;
};
export type DraftLesson = {
  name: string;
  lessonType: string;
  xpReward: number;
  exercises: DraftExercise[];
};

/** Tên biểu tượng Lucide cho dạng chọn tranh. */
const ICONS: Record<string, string> = {
  coffee: 'coffee',
  milk: 'milk',
  water: 'glass-water',
  cake: 'cake',
  house: 'house',
  door: 'door-open',
  bus: 'bus',
  hospital: 'hospital',
  market: 'store',
  shirt: 'shirt',
  shoes: 'footprints',
  music: 'music',
  book: 'book',
  movie: 'clapperboard',
  水: 'glass-water',
  苹果: 'apple',
  茶: 'coffee',
  钱: 'banknote',
  书: 'book',
  衣服: 'shirt',
  学校: 'school',
  医院: 'hospital',
  商店: 'store',
  电影: 'clapperboard',
  音乐: 'music',
  朋友: 'users',
};

const options = (right: Record<string, any>, wrong: Record<string, any>[]) => [
  { ...right, correct: true },
  ...wrong.map(item => ({ ...item, correct: false })),
];
const plain = (text: string) => text.replace(/[.?!,;，。？！]/g, '').trim();
const joined = (text: string) => (hasHan(text) ? text.replace(/\s+/g, '') : text);

const MARKS: Record<string, string> = {
  a: 'āáǎà',
  e: 'ēéěè',
  i: 'īíǐì',
  o: 'ōóǒò',
  u: 'ūúǔù',
  ü: 'ǖǘǚǜ',
};
/** Bốn thanh của một âm tiết và vị trí thanh đúng; null nếu là thanh nhẹ. */
export function toneVariants(syllable: string): { variants: string[]; tone: number } | null {
  for (const [vowel, marks] of Object.entries(MARKS)) {
    for (const [tone, mark] of [...marks].entries()) {
      if (syllable.includes(mark)) {
        return { variants: [...marks].map(item => syllable.replace(mark, item)), tone };
      }
    }
    void vowel;
  }
  return null;
}

/** Sinh các bài của một đơn vị từ từ, câu và hội thoại soạn sẵn. */
export function buildLessons(course: Pick<SeedCourse, 'toLang'>, unit: SeedUnit): DraftLesson[] {
  const isChinese = course.toLang === 'zh-Hans';
  const others = (word: SeedWord, count: number) => {
    const index = unit.words.indexOf(word);
    return Array.from(
      { length: count },
      (_, i) => unit.words[(index + i + 1 + (index % 3)) % unit.words.length],
    ).filter((item, i, list) => item !== word && list.indexOf(item) === i);
  };
  const reading = (word: SeedWord) => (isChinese ? toPinyin(word[0]) : `/${word[1]}/`);
  const practised = (text: string) =>
    unit.words
      .map(word => word[0])
      .filter(word =>
        isChinese ? joined(text).includes(word) : new RegExp(`\\b${word}`, 'i').test(text),
      );

  const meaning = (word: SeedWord): DraftExercise => ({
    type: 'E02',
    payload: {
      prompt: word[0],
      reading: reading(word),
      options: options(
        { text: word[2] },
        others(word, 3).map(item => ({ text: item[2] })),
      ),
    },
    words: [word[0]],
    explanationVi: `"${word[0]}" nghĩa là "${word[2]}".`,
  });
  const recall = (word: SeedWord): DraftExercise => ({
    type: 'E02',
    payload: {
      prompt: word[2],
      lang: 'vi',
      options: options(
        { text: word[0] },
        others(word, 3).map(item => ({ text: item[0] })),
      ),
    },
    words: [word[0]],
    difficulty: 2,
    explanationVi: `"${word[2]}" là "${word[0]}".`,
  });
  const listen = (word: SeedWord): DraftExercise => ({
    type: 'E06',
    payload: {
      prompt: word[0],
      options: options(
        { text: word[0] },
        others(word, 2).map(item => ({ text: item[0] })),
      ),
    },
    words: [word[0]],
    difficulty: 2,
    explanationVi: `Bạn vừa nghe "${word[0]}": ${word[2]}.`,
  });
  const typeIt = (word: SeedWord): DraftExercise => ({
    type: 'E05',
    payload: {
      prompt: word[2],
      lang: 'vi',
      acceptedAnswers: [word[0]],
      allowTypo: !isChinese,
      aiFallback: false,
    },
    words: [word[0]],
    difficulty: 3,
    explanationVi: `"${word[2]}" là "${word[0]}".`,
  });
  const picture = (word: SeedWord): DraftExercise | null => {
    const wrong = others(word, 7)
      .filter(item => ICONS[item[0]])
      .slice(0, 2);
    if (!ICONS[word[0]] || wrong.length < 2) return null;
    return {
      type: 'E01',
      payload: {
        prompt: word[0],
        reading: reading(word),
        options: options(
          { text: word[2], icon: ICONS[word[0]] },
          wrong.map(item => ({ text: item[2], icon: ICONS[item[0]] })),
        ),
      },
      words: [word[0]],
      explanationVi: `"${word[0]}" là "${word[2]}".`,
    };
  };
  const pairs = (words: SeedWord[]): DraftExercise => ({
    type: 'E09',
    payload: { pairs: words.map(word => ({ left: word[0], right: word[2] })), timeLimitSec: 60 },
    words: words.map(word => word[0]),
  });
  const wordLesson = (name: string, words: SeedWord[]): DraftLesson => ({
    name,
    lessonType: 'NEW',
    xpReward: 10,
    exercises: [
      ...words.flatMap(word => [picture(word) || meaning(word)]),
      listen(words[0]),
      listen(words[2]),
      recall(words[1]),
      recall(words[3]),
      pairs(words),
      typeIt(words[0]),
    ],
  });

  const build = ([text, vi]: [string, string], i: number): DraftExercise => {
    const inside = plain(text).toLowerCase();
    const extra = unit.words
      .map(word => word[0])
      .filter(word => !joined(inside).includes(word.toLowerCase()) && !word.includes(' '))
      .slice(i, i + 2);
    return {
      type: 'E03',
      payload: { prompt: vi, lang: 'vi', acceptedAnswers: [plain(text)], distractors: extra },
      words: practised(text),
      difficulty: 3,
      explanationVi: `Câu đúng: ${joined(text)}`,
    };
  };
  const translate = ([text, vi]: [string, string], i: number): DraftExercise => {
    const inside = plain(vi).toLowerCase();
    const extra = unit.words
      .flatMap(word => word[2].split(','))
      .map(word => word.trim())
      .filter(word => !word.includes(' ') && !tokenize(inside).includes(word.toLowerCase()))
      .slice(i, i + 2);
    return {
      type: 'E04',
      payload: { prompt: joined(text), acceptedAnswers: [plain(vi)], distractors: extra },
      words: practised(text),
      difficulty: 2,
      explanationVi: `${joined(text)} nghĩa là: ${vi}`,
    };
  };
  const gap = ([text, right, wrong, why]: SeedUnit['gaps'][number]): DraftExercise => ({
    type: 'E08',
    payload: {
      prompt: text,
      mode: 'choice',
      options: options(
        { text: right },
        wrong.map(item => ({ text: item })),
      ),
    },
    words: practised(text.replace('___', right)),
    difficulty: 2,
    explanationVi: why,
  });
  const hear = (index: number): DraftExercise => {
    const [text, vi] = unit.sentences[index];
    const wrong = unit.sentences.filter((_, i) => i !== index).slice(0, 2);
    return {
      type: 'E06',
      payload: {
        prompt: joined(text),
        translation: vi,
        options: options(
          { text: vi },
          wrong.map(item => ({ text: item[1] })),
        ),
      },
      words: practised(text),
      difficulty: 2,
      explanationVi: `${joined(text)} nghĩa là: ${vi}`,
    };
  };
  const dictate = (index: number): DraftExercise => {
    const [text, vi] = unit.sentences[index];
    return {
      type: 'E07',
      payload: {
        prompt: joined(text),
        translation: vi,
        acceptedAnswers: [joined(text)],
        allowTypo: !isChinese,
      },
      words: practised(text),
      difficulty: 4,
      explanationVi: `Câu vừa nghe: ${joined(text)}`,
    };
  };
  const say = ([text, vi]: [string, string]): DraftExercise => ({
    type: 'E10',
    payload: { prompt: joined(text), translation: vi, passScore: 60 },
    words: practised(text),
    difficulty: 3,
  });

  const [question, questionVi, answer, wrongAnswer] = unit.dialogue;
  const reply: DraftExercise = {
    type: 'E12',
    payload: {
      dialogue: [{ speaker: 'A', text: question, translation: questionVi }],
      options: options({ text: answer }, [{ text: wrongAnswer }]),
    },
    words: practised(`${question} ${answer}`),
    difficulty: 2,
    explanationVi: `"${question}" hỏi: ${questionVi}`,
  };
  const speakFree: DraftExercise = {
    type: 'E11',
    payload: {
      prompt: unit.speak[0],
      translation: unit.speak[1],
      sampleAnswers: [unit.speak[2]],
      maxSeconds: 20,
    },
    words: practised(unit.speak.join(' ')),
    difficulty: 4,
  };

  const lessons: DraftLesson[] = [
    wordLesson('Từ mới 1', unit.words.slice(0, 4)),
    wordLesson('Từ mới 2', unit.words.slice(4, 8)),
    {
      name: 'Ghép câu',
      lessonType: 'PRACTICE',
      xpReward: 10,
      exercises: [
        ...unit.sentences.slice(0, 2).map(translate),
        ...unit.gaps.map(gap),
        ...unit.sentences.map(build),
      ],
    },
  ];
  if (isChinese) lessons.push(characterLesson(unit));
  lessons.push(
    {
      name: 'Nghe và đáp lại',
      lessonType: 'LISTENING',
      xpReward: 12,
      exercises: [hear(0), hear(1), hear(2), reply, dictate(0), dictate(1), listen(unit.words[5])],
    },
    {
      name: 'Luyện nói',
      lessonType: 'SPEAKING',
      xpReward: 12,
      exercises: [...unit.sentences.slice(0, 3).map(say), speakFree, reply],
    },
  );
  if (unit.story) {
    const { title, lines, questions } = unit.story;
    lessons.push({
      name: title,
      lessonType: 'STORY',
      xpReward: 15,
      exercises: [
        {
          type: 'E13',
          payload: {
            title,
            lines: lines.map(([speaker, text, translation]) => ({ speaker, text, translation })),
            questions: questions.map(([afterLine, prompt, right, wrong]) => ({
              afterLine,
              prompt,
              options: options(
                { text: right },
                wrong.map(text => ({ text })),
              ),
            })),
          },
          words: practised(lines.map(line => line[1]).join(' ')),
          difficulty: 3,
        },
        ...unit.sentences.slice(0, 3).map(build),
        pairs(unit.words.slice(2, 7)),
      ],
    });
  }
  return lessons;
}

function characterLesson(unit: SeedUnit): DraftLesson {
  const exercises: DraftExercise[] = [];
  const single = unit.words.filter(word => [...word[0]].length === 1);
  for (const word of single) {
    const tones = toneVariants(toPinyin(word[0]));
    if (!tones || exercises.length >= 3) continue;
    exercises.push({
      type: 'E14',
      payload: {
        prompt: word[0],
        translation: word[2],
        options: tones.variants.map((text, i) => ({ text, correct: i === tones.tone })),
      },
      words: [word[0]],
      difficulty: 2,
      explanationVi: `${word[0]} đọc là ${tones.variants[tones.tone]}, thanh ${tones.tone + 1}.`,
    });
  }
  for (const word of unit.words.slice(0, 2)) {
    const right = toPinyin(word[0]);
    const wrong = [...new Set(unit.words.map(item => toPinyin(item[0])))].filter(
      item => item !== right,
    );
    exercises.push({
      type: 'E15',
      payload: {
        prompt: word[0],
        options: options(
          { text: right },
          wrong.slice(2, 5).map(text => ({ text })),
        ),
      },
      words: [word[0]],
      difficulty: 2,
      explanationVi: `${word[0]} đọc là ${right}.`,
    });
  }
  for (const char of unit.write || []) {
    const info = HANZI.find(row => row[0] === char);
    const uses = unit.words.filter(word => word[0].includes(char)).map(word => word[0]);
    if (info?.[6].length) {
      exercises.push({
        type: 'E18',
        payload: {
          prompt: `Chữ nào nghĩa là "${info[1]}"?`,
          options: options(
            { text: char },
            info[6].map(text => ({ text })),
          ),
        },
        words: uses,
        difficulty: 3,
        explanationVi: `${char} (${info[2]}) nghĩa là "${info[1]}".`,
      });
    }
    exercises.push({
      type: 'E16',
      payload: { char, assist: 'OUTLINE', hintAfterMisses: 3 },
      words: uses,
      difficulty: 3,
    });
  }
  return { name: 'Âm và chữ', lessonType: 'WRITING_HANZI', xpReward: 12, exercises };
}
