/** Giá trị mặc định khi quản trị viên chưa đổi trong trang Cấu hình. */
export const DEFAULT_SYSTEM_SETTINGS = {
  allowSignup: true,
  maintenanceMode: false,
  maintenanceMessage: '',
  bannerText: '',
  bannerHref: '',
  minXpForStreakDay: 10,
  maxStreakFreezes: 2,
  maxDailyReviewCards: 200,
  /** null = chưa đặt thời hạn, không tự xóa bản ghi giọng nói. */
  voiceRetentionDays: null as number | null,
  bank: { bankName: '', bankBin: '', accountNumber: '', accountName: '' },
  aiPricing: { inputPerMillion: null as number | null, outputPerMillion: null as number | null },
  aiMonthlyBudget: null as number | null,
  aiGuards: { emailAt80: true, cheapModelAt95: true, stopDraftAt100: true },
  league: { groupSize: 30, promoteCount: 7, demoteCount: 5 },
  /** Luật đã lưu cho tuần sau; `from` trống nghĩa là chưa đổi gì. */
  leagueNext: { from: '', groupSize: 30, promoteCount: 7, demoteCount: 5 },
  leagueRewards: [100, 60, 40],
  leaguePromoteReward: 30,
  shop: { streakFreeze: 200, xpBoost: 120, avatarFrame: 300, appIcon: 500 },
  streakMilestones: [
    { days: 7, gems: 20 },
    { days: 14, gems: 50 },
    { days: 30, gems: 100 },
    { days: 60, gems: 150 },
    { days: 100, gems: 200 },
    { days: 200, gems: 300 },
    { days: 365, gems: 500 },
  ],
};
export type SystemSettings = typeof DEFAULT_SYSTEM_SETTINGS;

/** Luật giải đấu của tuần bắt đầu ngày `week`. */
export function leagueRulesFor(settings: SystemSettings, week: string): SystemSettings['league'] {
  const { from, ...next } = settings.leagueNext;
  return from && from <= week ? next : settings.league;
}

export const DEFAULT_USER_SETTINGS = {
  learning: {
    dailyGoalXp: 20,
    soundEffects: true,
    autoPlayAudio: true,
    listeningEnabled: true,
    speakingEnabled: true,
    haptics: true,
    pinyinMode: 'ALWAYS',
    script: 'SIMPLIFIED',
    accent: 'US',
  },
  display: { theme: 'SYSTEM', fontSize: 'M', uiLanguage: 'vi', reduceMotion: false },
  listening: { level: 'normal', autoReveal: true, showVocab: true, twice: false, sounds: true },
  reminder: { enabled: false, time: '20:30', channels: { push: true, email: false } },
  privacy: {
    showInLeague: true,
    discoverable: true,
    shareActivity: true,
    publicLeaderboard: true,
    voiceConsent: false,
    keepRecordings: false,
    allowVoiceImprovement: false,
    voiceConsentAt: null as string | null,
  },
};
export type UserSettings = typeof DEFAULT_USER_SETTINGS;

/** Các giá trị được phép cho mục chọn; mục không liệt kê chỉ kiểm tra kiểu dữ liệu. */
const CHOICES: Record<string, unknown[]> = {
  'learning.dailyGoalXp': [10, 20, 30, 50],
  'learning.pinyinMode': ['ALWAYS', 'NEW_ONLY', 'OFF'],
  'learning.script': ['SIMPLIFIED', 'TRADITIONAL'],
  'learning.accent': ['US', 'UK'],
  'listening.level': ['easy', 'normal', 'hard'],
  'display.theme': ['SYSTEM', 'LIGHT', 'DARK'],
  'display.fontSize': ['S', 'M', 'L'],
  'display.uiLanguage': ['vi', 'en'],
};

/** Trộn sâu `patch` vào `base`; chỉ nhận khóa có trong `shape` và đúng kiểu. */
export function mergeKnown<T extends Record<string, any>>(
  shape: T,
  base: any,
  patch: any,
  path = '',
): T {
  const next: Record<string, any> = {};
  for (const key of Object.keys(shape)) {
    const sample = shape[key];
    const full = path ? `${path}.${key}` : key;
    const current = base?.[key] === undefined ? sample : base[key];
    const incoming = patch?.[key];
    if (sample && typeof sample === 'object' && !Array.isArray(sample)) {
      next[key] = mergeKnown(sample, current, incoming, full);
      continue;
    }
    next[key] = current;
    if (incoming === undefined) continue;
    const sameKind =
      sample === null
        ? incoming === null || ['number', 'string'].includes(typeof incoming)
        : Array.isArray(sample)
          ? Array.isArray(incoming)
          : typeof incoming === typeof sample;
    if (!sameKind) continue;
    if (CHOICES[full] && !CHOICES[full].includes(incoming)) continue;
    if (full === 'reminder.time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(incoming)) continue;
    next[key] = incoming;
  }
  return next as T;
}
