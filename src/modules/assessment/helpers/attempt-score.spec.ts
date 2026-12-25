import { convertSection, rubricToPoints, ScoreSchema } from './attempt-score';

describe('rubricToPoints', () => {
  it('đổi theo tỉ lệ và không vượt điểm của câu', () => {
    expect(rubricToPoints(4.5, 9, 10)).toBe(5);
    expect(rubricToPoints(70, 9, 10)).toBe(10);
    expect(rubricToPoints(0, 9, 10)).toBe(0);
    expect(rubricToPoints(-1, 9, 10)).toBe(0);
    expect(rubricToPoints(5, 0, 10)).toBe(0);
  });
});

describe('convertSection', () => {
  const schema: ScoreSchema = {
    sections: {
      LISTENING: {
        questionCount: 40,
        marks: [
          [30, 7],
          [16, 5],
          [23, 6],
        ],
      },
    },
  };

  it('lấy mức cao nhất đã đạt và cho biết mức kế tiếp', () => {
    expect(convertSection(schema, 'LISTENING', 29, 40)).toMatchObject({
      score: 6,
      nextScore: 7,
      nextCorrect: 30,
      isApproximate: true,
    });
    expect(convertSection(schema, 'LISTENING', 40, 40)).toMatchObject({
      score: 7,
      nextScore: null,
    });
  });

  it('không đoán dưới mức thấp nhất, khi thiếu câu hoặc thiếu bảng', () => {
    expect(convertSection(schema, 'LISTENING', 15, 40)).toMatchObject({
      score: null,
      nextScore: 5,
    });
    expect(convertSection(schema, 'LISTENING', 10, 20)).toBeNull();
    expect(convertSection(schema, 'READING', 30, 40)).toBeNull();
    expect(convertSection(null, 'LISTENING', 30, 40)).toBeNull();
  });
});
