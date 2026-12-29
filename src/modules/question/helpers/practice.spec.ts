import { pickPracticeIds } from './question.helper';

describe('pickPracticeIds', () => {
  const rows = [
    { id: 'a1', questionGroupId: 'a' },
    { id: 'x' },
    { id: 'a2', questionGroupId: 'a' },
    { id: 'y' },
    { id: 'a3', questionGroupId: 'a' },
  ];
  const order = (...values: number[]) => {
    let index = 0;
    return () => values[index++];
  };

  it('giữ trọn nhóm câu chung đoạn đọc, đúng thứ tự', () => {
    expect(pickPracticeIds(rows, 10, order(2, 1, 3))).toEqual(['x', 'a1', 'a2', 'a3', 'y']);
  });

  it('nhóm không vừa số câu còn lại thì nhường câu lẻ', () => {
    expect(pickPracticeIds(rows, 2, order(1, 2, 3))).toEqual(['x', 'y']);
  });

  it('chỉ có nhóm lớn hơn giới hạn thì lấy phần đầu', () => {
    expect(pickPracticeIds([rows[0], rows[2], rows[4]], 2)).toEqual(['a1', 'a2']);
    expect(pickPracticeIds([], 5)).toEqual([]);
  });
});
