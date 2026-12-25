const BASE_POINTS = 50;
const SPEED_POINTS = 50;
const ELO_K = 32;

/** Đúng được 50 điểm và tối đa 50 điểm theo thời gian còn lại. Không báo thời gian thì không có điểm tốc độ. */
export function answerPoints(isCorrect: boolean, timeTakenMs: number, limitSeconds: number) {
  if (!isCorrect) return 0;
  const limit = limitSeconds * 1000;
  if (!(timeTakenMs > 0) || !(limit > 0)) return BASE_POINTS;
  return BASE_POINTS + Math.round(SPEED_POINTS * Math.max(0, 1 - timeTakenMs / limit));
}

/** Khoảng Elo chấp nhận khi ghép trận, nới dần để người chờ lâu vẫn có đối thủ. */
export function eloWindow(waitedMs: number): number {
  return 100 + 15 * Math.max(0, Math.floor(waitedMs / 1000));
}

export type Contestant = { userId: string; score: number; elo: number };
export type Outcome = { userId: string; result: 'WIN' | 'LOSS' | 'DRAW'; eloChange: number };

/** Kết quả trận. Elo của mọi người tính từ điểm trước trận, nên tổng thay đổi của hai người bằng 0. */
export function settleOutcomes(players: Contestant[], isRated: boolean): Outcome[] {
  return players.map(player => {
    const others = players.filter(item => item.userId !== player.userId);
    const rival = others.sort((a, b) => b.score - a.score)[0];
    const points =
      !rival || player.score > rival.score ? 1 : player.score === rival.score ? 0.5 : 0;
    const expected = rival ? 1 / (1 + 10 ** ((rival.elo - player.elo) / 400)) : points;
    return {
      userId: player.userId,
      result: points === 1 ? 'WIN' : points === 0.5 ? 'DRAW' : 'LOSS',
      eloChange: isRated ? Math.round(ELO_K * (points - expected)) || 0 : 0,
    };
  });
}

export const BOT_LEVELS = {
  EASY: { accuracy: 0.4, minMs: 8000, maxMs: 20000 },
  MEDIUM: { accuracy: 0.6, minMs: 5000, maxMs: 14000 },
  HARD: { accuracy: 0.85, minMs: 2500, maxMs: 8000 },
};
export type BotLevel = keyof typeof BOT_LEVELS;
