import { compileExercise, gradeAnswer, validatePayload } from '../../modules/exercise/core';
import { toPinyin } from '../../modules/lexicon/service/reading';
import { buildLessons, toneVariants } from './builder';
import { EN_A1 } from './en-a1';
import { HANZI, ZH_HSK1 } from './zh-hsk1';

test.each([EN_A1, ZH_HSK1])('mọi câu của $slug hợp lệ và chấm được', course => {
  const problems: string[] = [];
  for (const unit of course.sections.flatMap(section => section.units)) {
    expect(unit.words).toHaveLength(8);
    for (const lesson of buildLessons(course, unit)) {
      expect(lesson.exercises.length).toBeGreaterThanOrEqual(5);
      for (const [i, draft] of lesson.exercises.entries()) {
        const label = `${unit.name}/${lesson.name}/${i + 1} ${draft.type}`;
        for (const issue of validatePayload(draft.type, draft.payload)) {
          problems.push(`${label}: ${issue.path} ${issue.message}`);
        }
        const exercise = compileExercise(
          { id: 'x', ...draft },
          { toLang: course.toLang, reading: toPinyin },
        );
        const { tiles, acceptedAnswers, joiner } = exercise.payload;
        if (tiles) {
          const right = tiles
            .slice(0, tiles.length - draft.payload.distractors.length)
            .map((tile: any) => tile.text);
          if (!gradeAnswer(exercise, { tiles: right }).correct) {
            problems.push(
              `${label}: ghép đúng vẫn sai (${right.join(joiner)} / ${acceptedAnswers})`,
            );
          }
        }
        if (['E05', 'E07'].includes(draft.type)) {
          const text = draft.payload.acceptedAnswers[0];
          if (!gradeAnswer(exercise, { text }).correct) problems.push(`${label}: gõ đúng vẫn sai`);
        }
        const isLearnt = ['E10', 'E11', 'E12'].includes(draft.type) || draft.words.length > 0;
        if (!isLearnt) problems.push(`${label}: không gắn từ nào`);
      }
    }
    for (const char of unit.write || []) {
      if (!HANZI.some(row => row[0] === char)) problems.push(`Thiếu dữ liệu chữ ${char}`);
    }
  }
  expect(problems).toEqual([]);
});

test('bốn thanh của một âm tiết', () => {
  expect(toneVariants('hǎo')).toEqual({ variants: ['hāo', 'háo', 'hǎo', 'hào'], tone: 2 });
  expect(toneVariants('ma')).toBeNull();
});
