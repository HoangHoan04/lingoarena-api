export type Sound = {
  symbol: string;
  type: 'vowel' | 'consonant';
  example: string;
  examples: string[];
  /** Lỗi người Việt hay gặp. */
  tip?: string;
  /** Ký hiệu SAPI của Azure cho âm này. */
  sapi: string[];
};

const s = (
  symbol: string,
  type: Sound['type'],
  examples: string,
  sapi: string,
  tip?: string,
): Sound => {
  const words = examples.split(' ');
  return { symbol, type, example: words[0], examples: words, tip, sapi: sapi.split(' ') };
};

/** 44 âm tiếng Anh. */
export const IPA_SOUNDS: Sound[] = [
  s('iː', 'vowel', 'see tea green', 'iy', 'Kéo dài và căng môi, đừng đọc ngắn như /ɪ/.'),
  s('ɪ', 'vowel', 'sit big milk', 'ih', 'Ngắn và thả lỏng, khác với "i" tiếng Việt.'),
  s('e', 'vowel', 'bed ten egg', 'eh'),
  s('æ', 'vowel', 'cat bag apple', 'ae', 'Mở miệng rộng hơn /e/, dễ bị đọc thành "e".'),
  s('ɑː', 'vowel', 'car father park', 'aa'),
  s('ɒ', 'vowel', 'hot box shop', 'oh'),
  s('ɔː', 'vowel', 'door four talk', 'ao'),
  s('ʊ', 'vowel', 'book good put', 'uh'),
  s('uː', 'vowel', 'food blue two', 'uw', 'Kéo dài và chu môi, đừng đọc ngắn như /ʊ/.'),
  s('ʌ', 'vowel', 'cup sun mother', 'ah'),
  s('ɜː', 'vowel', 'bird work nurse', 'er'),
  s('ə', 'vowel', 'about teacher sofa', 'ax', 'Âm lướt rất nhẹ ở âm tiết không nhấn.'),
  s('eɪ', 'vowel', 'day name rain', 'ey', 'Trượt đủ hai phần, đừng dừng ở "ê".'),
  s('aɪ', 'vowel', 'my time five', 'ay'),
  s('ɔɪ', 'vowel', 'boy coin toy', 'oy'),
  s('aʊ', 'vowel', 'house now brown', 'aw'),
  s('əʊ', 'vowel', 'go home phone', 'ow', 'Trượt đủ hai phần, đừng dừng ở "ô".'),
  s('ɪə', 'vowel', 'near ear beer', ''),
  s('eə', 'vowel', 'hair chair where', ''),
  s('ʊə', 'vowel', 'tour pure sure', ''),
  s('p', 'consonant', 'pen happy stop', 'p', 'Bật hơi ở đầu từ, dễ bị đọc thành "b".'),
  s('b', 'consonant', 'bag baby job', 'b'),
  s('t', 'consonant', 'tea water cat', 't', 'Đừng bỏ âm /t/ ở cuối từ.'),
  s('d', 'consonant', 'dog day bed', 'd', 'Đừng bỏ âm /d/ ở cuối từ.'),
  s('k', 'consonant', 'key cake book', 'k'),
  s('g', 'consonant', 'go bag girl', 'g'),
  s('f', 'consonant', 'fish coffee leaf', 'f'),
  s('v', 'consonant', 'van river five', 'v', 'Ở cuối từ vẫn phải rung, đừng đọc thành "p".'),
  s(
    'θ',
    'consonant',
    'think three bath',
    'th',
    'Đặt đầu lưỡi giữa hai hàm răng, khác "th" tiếng Việt.',
  ),
  s('ð', 'consonant', 'this mother they', 'dh', 'Đặt lưỡi giữa răng và rung, đừng đọc thành "d".'),
  s('s', 'consonant', 'sun city bus', 's', 'Đừng bỏ âm /s/ ở cuối từ.'),
  s('z', 'consonant', 'zoo busy nose', 'z', 'Rung dây thanh, đừng đọc thành /s/.'),
  s('ʃ', 'consonant', 'she fish shop', 'sh', 'Chu môi, khác với /s/.'),
  s('ʒ', 'consonant', 'usually vision measure', 'zh'),
  s('h', 'consonant', 'hat house behind', 'h'),
  s('tʃ', 'consonant', 'chair teacher watch', 'ch', 'Bật mạnh hơn "ch" tiếng Việt.'),
  s('dʒ', 'consonant', 'job orange page', 'jh', 'Rung và bật mạnh, đừng đọc thành "d" hay "gi".'),
  s('m', 'consonant', 'man summer time', 'm'),
  s('n', 'consonant', 'no dinner ten', 'n'),
  s('ŋ', 'consonant', 'sing long bank', 'ng'),
  s(
    'l',
    'consonant',
    'leg hello ball',
    'l',
    'Ở cuối từ vẫn chạm lưỡi, đừng đọc thành "n" hay "o".',
  ),
  s('r', 'consonant', 'red sorry right', 'r', 'Cong lưỡi, không rung lưỡi.'),
  s('j', 'consonant', 'yes you yellow', 'y'),
  s('w', 'consonant', 'we window away', 'w'),
];

/** Âm và thanh tiếng Trung người Việt hay nhầm. Chưa có điểm từng âm cho tiếng Trung. */
export const ZH_SOUNDS = [
  {
    sound: 'zh',
    examples: ['中 zhōng', '这 zhè'],
    commonMistake: 'Cong lưỡi, đừng đọc như "ch" hay z.',
  },
  { sound: 'ch', examples: ['吃 chī', '车 chē'], commonMistake: 'Cong lưỡi và bật hơi mạnh.' },
  { sound: 'sh', examples: ['是 shì', '书 shū'], commonMistake: 'Cong lưỡi, khác với s.' },
  {
    sound: 'r',
    examples: ['人 rén', '热 rè'],
    commonMistake: 'Cong lưỡi, không rung như "r" tiếng Việt.',
  },
  {
    sound: 'j',
    examples: ['家 jiā', '九 jiǔ'],
    commonMistake: 'Mặt lưỡi áp vòm miệng, không bật hơi.',
  },
  { sound: 'q', examples: ['七 qī', '去 qù'], commonMistake: 'Giống j nhưng bật hơi mạnh.' },
  {
    sound: 'x',
    examples: ['谢 xiè', '学 xué'],
    commonMistake: 'Mặt lưỡi gần vòm miệng, khác "s" và "x" tiếng Việt.',
  },
  {
    sound: 'z',
    examples: ['在 zài', '再 zài'],
    commonMistake: 'Đầu lưỡi sau răng, không bật hơi.',
  },
  {
    sound: 'c',
    examples: ['菜 cài', '次 cì'],
    commonMistake: 'Giống z nhưng bật hơi, không phải "c" tiếng Việt.',
  },
  { sound: 'ü', examples: ['女 nǚ', '绿 lǜ'], commonMistake: 'Tròn môi khi đọc "i".' },
];

export const SAPI_TO_IPA: Record<string, string> = Object.fromEntries(
  IPA_SOUNDS.flatMap(sound => sound.sapi.filter(Boolean).map(code => [code, sound.symbol])),
);
