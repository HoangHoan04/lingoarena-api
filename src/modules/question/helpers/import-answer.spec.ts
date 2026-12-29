import { readImportAnswer } from './import-answer';

const pick = (...right: boolean[]) => right.map(isCorrect => ({ isCorrect }));

describe('readImportAnswer', () => {
  it('trắc nghiệm cần hai phương án và đáp án đúng', () => {
    expect(readImportAnswer('SINGLE_CHOICE', 'A', 'x', pick(true, false))).toBeUndefined();
    expect(() => readImportAnswer('SINGLE_CHOICE', 'D', 'x', pick(false, false))).toThrow();
    expect(() => readImportAnswer('SINGLE_CHOICE', 'A', 'x', pick(true))).toThrow();
    expect(() => readImportAnswer('SINGLE_CHOICE', 'A,B', 'x', pick(true, true))).toThrow();
    expect(readImportAnswer('MULTI_CHOICE', 'A,B', 'x', pick(true, true))).toBeUndefined();
  });

  it('điền khuyết: nhiều ô trống, nhiều cách viết', () => {
    expect(readImportAnswer('FILL_BLANK', 'go/goes; to', 'She ___ ___ school', [])).toEqual({
      blanks: ['go', 'to'],
      accepted: [['go', 'goes'], ['to']],
    });
    expect(() => readImportAnswer('FILL_BLANK', 'go', 'She ___ ___ school', [])).toThrow();
    expect(() => readImportAnswer('FILL_BLANK', '', 'She ___', [])).toThrow();
  });

  it('đúng, sai, không có thông tin', () => {
    expect(readImportAnswer('TRUE_FALSE_NG', 'ng', 'x', [])).toEqual({ value: 'NOT_GIVEN' });
    expect(readImportAnswer('TRUE_FALSE_NG', 'Đúng', 'x', [])).toEqual({ value: 'TRUE' });
    expect(() => readImportAnswer('TRUE_FALSE_NG', 'B', 'x', [])).toThrow();
  });
});
