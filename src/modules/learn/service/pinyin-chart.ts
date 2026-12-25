/** Bảng pinyin tham khảo: thanh mẫu, vận mẫu, thanh điệu, biến điệu và các âm tiết có thật. */
const VOWELS: Record<string, string> = {
  a: 'āáǎà',
  e: 'ēéěè',
  i: 'īíǐì',
  o: 'ōóǒò',
  u: 'ūúǔù',
  ü: 'ǖǘǚǜ',
};

/** Đặt dấu thanh: ưu tiên a, e; "ou" đặt ở o; còn lại đặt ở nguyên âm cuối. */
export function withTone(base: string, tone: 1 | 2 | 3 | 4): string {
  const at = base.includes('a')
    ? base.indexOf('a')
    : base.includes('e')
      ? base.indexOf('e')
      : base.includes('ou')
        ? base.indexOf('o')
        : Math.max(...['i', 'o', 'u', 'ü'].map(vowel => base.lastIndexOf(vowel)));
  return base.slice(0, at) + VOWELS[base[at]][tone - 1] + base.slice(at + 1);
}

const TABLE: Record<string, string> = {
  '': 'a o e ai ei ao ou an en ang eng er',
  b: 'a o ai ei ao an en ang eng i ie iao ian in ing u',
  p: 'a o ai ei ao ou an en ang eng i ie iao ian in ing u',
  m: 'a o e ai ei ao ou an en ang eng i ie iao iu ian in ing u',
  f: 'a o ei ou an en ang eng u',
  d: 'a e ai ei ao ou an en ang eng ong i ie iao iu ian ing u uo ui uan un',
  t: 'a e ai ao ou an ang eng ong i ie iao ian ing u uo ui uan un',
  n: 'a e ai ei ao ou an en ang eng ong i ie iao iu ian in iang ing u uo uan ü üe',
  l: 'a e ai ei ao ou an ang eng ong i ia ie iao iu ian in iang ing u uo uan un ü üe',
  g: 'a e ai ei ao ou an en ang eng ong u ua uo uai ui uan un uang',
  k: 'a e ai ei ao ou an en ang eng ong u ua uo uai ui uan un uang',
  h: 'a e ai ei ao ou an en ang eng ong u ua uo uai ui uan un uang',
  j: 'i ia ie iao iu ian in iang ing iong u ue uan un',
  q: 'i ia ie iao iu ian in iang ing iong u ue uan un',
  x: 'i ia ie iao iu ian in iang ing iong u ue uan un',
  zh: 'a e i ai ei ao ou an en ang eng ong u ua uo uai ui uan un uang',
  ch: 'a e i ai ao ou an en ang eng ong u ua uo uai ui uan un uang',
  sh: 'a e i ai ei ao ou an en ang eng u ua uo uai ui uan un uang',
  r: 'e i ao ou an en ang eng ong u ua uo ui uan un',
  z: 'a e i ai ei ao ou an en ang eng ong u uo ui uan un',
  c: 'a e i ai ao ou an en ang eng ong u uo ui uan un',
  s: 'a e i ai ao ou an en ang eng ong u uo ui uan un',
  y: 'i a e ao ou an in ang ing ong u ue uan un',
  w: 'u a o ai ei an en ang eng',
};

const initial = (pinyin: string, example: string, char: string, tip?: string) => ({
  pinyin,
  example,
  char,
  tip,
});

export const PINYIN_CHART = {
  tones: [
    {
      tone: 1,
      mark: 'ˉ',
      example: 'mā',
      char: '妈',
      title: 'Thanh 1',
      description: 'Cao và bằng, giữ đều hơi. Gần với thanh ngang nhưng cao hơn.',
    },
    {
      tone: 2,
      mark: 'ˊ',
      example: 'má',
      char: '麻',
      title: 'Thanh 2',
      description: 'Đi từ giữa lên cao, như khi hỏi lại. Gần với thanh sắc.',
    },
    {
      tone: 3,
      mark: 'ˇ',
      example: 'mǎ',
      char: '马',
      title: 'Thanh 3',
      description: 'Xuống thấp rồi lên nhẹ. Gần với thanh hỏi.',
    },
    {
      tone: 4,
      mark: 'ˋ',
      example: 'mà',
      char: '骂',
      title: 'Thanh 4',
      description: 'Từ cao xuống thấp, dứt khoát. Ngắn và mạnh hơn thanh huyền.',
    },
    {
      tone: 5,
      mark: '',
      example: 'ma',
      char: '吗',
      title: 'Thanh nhẹ',
      description: 'Đọc nhẹ và ngắn, không ghi dấu.',
    },
  ],
  initials: [
    initial('b', 'bà', '爸', 'Như p trong tiếng Việt, không bật hơi, không rung.'),
    initial('p', 'pà', '怕', 'Như b nhưng bật mạnh hơi ra.'),
    initial('m', 'mā', '妈'),
    initial('f', 'fàn', '饭', 'Như ph trong tiếng Việt.'),
    initial('d', 'dà', '大', 'Như t trong tiếng Việt, không bật hơi.'),
    initial('t', 'tā', '他', 'Như th trong tiếng Việt.'),
    initial('n', 'nǐ', '你'),
    initial('l', 'lái', '来'),
    initial('g', 'gè', '个', 'Như c/k trong tiếng Việt, không bật hơi.'),
    initial('k', 'kàn', '看', 'Như g ở trên nhưng bật hơi mạnh.'),
    initial('h', 'hǎo', '好', 'Âm ma sát ở cuống lưỡi, giữa h và kh.'),
    initial('j', 'jiā', '家', 'Gần với ch, mặt lưỡi áp vòm cứng, không bật hơi.'),
    initial('q', 'qī', '七', 'Như j nhưng bật hơi.'),
    initial('x', 'xiè', '谢', 'Gần với x, mặt lưỡi nâng sát vòm cứng.'),
    initial('zh', 'zhōng', '中', 'Cong lưỡi, gần tr, không bật hơi.'),
    initial('ch', 'chī', '吃', 'Như zh nhưng bật hơi.'),
    initial('sh', 'shì', '是', 'Cong lưỡi, gần s trong giọng miền Trung, miền Nam.'),
    initial('r', 'rén', '人', 'Cong lưỡi và rung nhẹ.'),
    initial('z', 'zài', '在', 'Đầu lưỡi chạm răng, không bật hơi.'),
    initial('c', 'cài', '菜', 'Như z nhưng bật hơi.'),
    initial('s', 'sān', '三', 'Như x trong tiếng Việt.'),
  ],
  finals: [
    initial('a', 'bā', '八'),
    initial('o', 'wǒ', '我'),
    initial('e', 'hē', '喝', 'Gần với ơ kéo dài, môi không tròn.'),
    initial('i', 'nǐ', '你', 'Sau z, c, s, zh, ch, sh, r đọc gần như ư.'),
    initial('u', 'bù', '不'),
    initial('ü', 'nǚ', '女', 'Như uy: miệng tròn, lưỡi ở vị trí i. Sau j, q, x, y viết là u.'),
    initial('ai', 'ài', '爱'),
    initial('ei', 'běi', '北', 'Như ây.'),
    initial('ao', 'hǎo', '好'),
    initial('ou', 'dōu', '都', 'Như âu.'),
    initial('an', 'sān', '三'),
    initial('en', 'hěn', '很', 'Như ân.'),
    initial('ang', 'máng', '忙'),
    initial('eng', 'lěng', '冷', 'Như âng.'),
    initial('ong', 'zhōng', '中', 'Như ung.'),
    initial('er', 'èr', '二', 'Đọc ơ rồi cong lưỡi.'),
    initial('ia', 'jiā', '家'),
    initial('ie', 'xiè', '谢', 'Như i-ê.'),
    initial('iao', 'xiǎo', '小'),
    initial('iu', 'liù', '六', 'Viết tắt của iou, đọc i-âu.'),
    initial('ian', 'tiān', '天', 'Đọc như i-en.'),
    initial('in', 'jīn', '今'),
    initial('iang', 'xiǎng', '想'),
    initial('ing', 'míng', '明'),
    initial('iong', 'xióng', '熊'),
    initial('ua', 'huā', '花'),
    initial('uo', 'duō', '多', 'Như ua trong "mua".'),
    initial('uai', 'kuài', '快'),
    initial('ui', 'shuǐ', '水', 'Viết tắt của uei, đọc u-ây.'),
    initial('uan', 'guān', '关'),
    initial('un', 'chūn', '春', 'Viết tắt của uen, đọc u-ân.'),
    initial('uang', 'huáng', '黄'),
    initial('üe', 'xué', '学'),
    initial('üan', 'yuán', '元'),
    initial('ün', 'yún', '云'),
  ],
  sandhi: [
    {
      title: 'Hai thanh 3 liền nhau',
      rule: 'Âm tiết trước đọc thành thanh 2. Khi viết vẫn giữ dấu thanh 3.',
      examples: [
        { text: '你好', pinyin: 'nǐ hǎo → ní hǎo' },
        { text: '很好', pinyin: 'hěn hǎo → hén hǎo' },
      ],
    },
    {
      title: 'Biến điệu của 不 (bù)',
      rule: 'Trước thanh 4, 不 đọc thành thanh 2.',
      examples: [
        { text: '不是', pinyin: 'bú shì' },
        { text: '不去', pinyin: 'bú qù' },
      ],
    },
    {
      title: 'Biến điệu của 一 (yī)',
      rule: 'Trước thanh 4 đọc thành thanh 2; trước thanh 1, 2, 3 đọc thành thanh 4. Đứng một mình hoặc trong số đếm giữ thanh 1.',
      examples: [
        { text: '一个', pinyin: 'yí gè' },
        { text: '一起', pinyin: 'yì qǐ' },
      ],
    },
  ],
  syllables: Object.entries(TABLE).flatMap(([head, finals]) =>
    finals.split(' ').map(final => {
      const base = head + final;
      return { base, tones: ([1, 2, 3, 4] as const).map(tone => withTone(base, tone)) };
    }),
  ),
};
