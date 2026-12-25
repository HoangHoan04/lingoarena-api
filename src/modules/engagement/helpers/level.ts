/** Cấp độ tăng chậm dần: cấp n cần 50 × (n − 1)² XP. */
export function levelOf(points: number): number {
  return Math.floor(Math.sqrt(Math.max(0, points) / 50)) + 1;
}
