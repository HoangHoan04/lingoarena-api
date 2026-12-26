/** Điểm do máy khách báo nên XP bị giới hạn thấp, để không ảnh hưởng giải đấu. */
export const GAME_XP = { perRound: 10, perDay: 30, minSeconds: 15 };

/** 1 XP cho mỗi 2 câu đúng. */
export function gameXp(correct: number, seconds: number, earnedToday: number): number {
  if (seconds < GAME_XP.minSeconds) return 0;
  const left = Math.max(0, GAME_XP.perDay - earnedToday);
  return Math.min(GAME_XP.perRound, Math.floor(correct / 2), left);
}
