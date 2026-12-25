export type PlacementState = {
  /** Khoảng đơn vị còn có thể là điểm bắt đầu: [low, high]. */
  low: number;
  high: number;
  asked: { id: string; unit: number; type: string; correct?: boolean }[];
};

export const MAX_QUESTIONS = 16;
const PER_STEP = 2;

export const initialState = (unitCount: number): PlacementState => ({
  low: 0,
  high: unitCount - 1,
  asked: [],
});

/** Đơn vị đang được kiểm tra: đứng giữa khoảng còn lại. */
export const probeUnit = (state: PlacementState) => Math.floor((state.low + state.high) / 2);

/**
 * Tìm nhị phân: đúng 2 câu ở một đơn vị thì điểm bắt đầu nằm phía sau, sai 2 câu thì nằm từ đó
 * trở về trước. Một đúng một sai thì hỏi thêm câu thứ ba.
 */
export function advance(state: PlacementState): PlacementState {
  const unit = probeUnit(state);
  const here = state.asked.filter(item => item.unit === unit && item.correct !== undefined);
  const right = here.filter(item => item.correct).length;
  const wrong = here.length - right;
  if (right >= PER_STEP) return { ...state, low: Math.min(unit + 1, state.high + 1) };
  if (wrong >= PER_STEP) return { ...state, high: unit };
  return state;
}

export function isFinished(state: PlacementState): boolean {
  if (state.asked.filter(item => item.correct !== undefined).length >= MAX_QUESTIONS) return true;
  if (state.low > state.high) return true;
  if (state.low < state.high) return false;
  // Còn một đơn vị: dừng khi đã hỏi đủ ở đơn vị này (khi đó high = low do trả lời sai).
  const here = state.asked.filter(item => item.unit === state.low && item.correct === false).length;
  return here >= PER_STEP;
}

export function confidence(state: PlacementState, unitCount: number): number {
  const left = Math.max(0, state.high - state.low);
  return unitCount <= 1 ? 100 : Math.round(100 * (1 - left / unitCount));
}
