import { itemExercise, score } from './session.rules';

const item = (id: string, meaningVi: string) => ({
  id,
  language: 'en',
  kind: 'word',
  text: id,
  meaningVi,
});

describe('phiên học', () => {
  test('câu nói, nghe bỏ qua không tính sai; câu khác bỏ qua vẫn là sai', () => {
    expect(
      score([
        { type: 'E02', correct: true },
        { type: 'E10', correct: false, skipped: true },
        { type: 'E03', correct: false, skipped: true },
      ]),
    ).toEqual({ correct: 1, total: 2, accuracy: 50 });
  });
  test('câu sinh tự động không có hai đáp án cùng nghĩa', () => {
    const ex = itemExercise(item('cat', 'mèo'), [
      item('kitty', 'Mèo'),
      item('dog', 'chó'),
      item('bird', 'chim'),
    ]);
    expect(ex.payload.options.map((o: any) => o.text).sort()).toEqual(['chim', 'chó', 'mèo']);
    expect(itemExercise(item('cat', 'mèo'), [item('kitty', 'mèo')])).toBeNull();
  });
});
