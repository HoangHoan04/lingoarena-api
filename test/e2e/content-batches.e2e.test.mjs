/** Nội dung nạp theo lô: truyện tranh, đơn vị mới trên đường học, nguồn và giấy phép. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, describe, test } from 'node:test';
import { newUser, ok } from './helpers.mjs';

describe('nội dung theo lô', () => {
  let user;
  before(async () => {
    user = await newUser('batch');
  });

  test('truyện tranh có ảnh bìa, ảnh từng trang, tên tác giả và giấy phép', async () => {
    const list = await ok('POST', '/user/stories/pagination', { skip: 0, take: 100, where: {} }, user.token);
    const cover = list.find(story => story.coverUrl);
    assert.ok(cover, 'chưa có truyện tranh nào');
    const story = await ok('GET', `/user/stories/${cover.id}`, undefined, user.token);
    assert.equal(story.license, 'CC BY');
    assert.match(story.credit, /Tranh: /);
    assert.match(story.sourceUrl, /^https:\/\//);
    assert.ok(story.pages.every(page => page.imageUrl.startsWith('/stories/') && page.sentences.length));
    assert.ok(story.newWords.length > 0);
  });

  test('đơn vị của lô nằm sau đơn vị gốc, đường học vẫn nhẹ', async () => {
    const courses = await ok('GET', '/user/learn/courses', undefined, user.token);
    const course = courses.find(item => item.toLang === 'en');
    await ok('POST', '/user/learn/me/courses', { courseId: course.id }, user.token);
    const path = await ok('GET', '/user/learn/path', undefined, user.token);
    const names = path.sections.map(section => section.title);
    assert.equal(names[0], 'Những câu đầu tiên');
    assert.ok(names.includes('Đi xa và kể lại'), names.join(', '));
    const size = JSON.stringify(path).length;
    assert.ok(size < 150_000, `đường học quá nặng: ${size}`);
  });

  test('đề TOEIC tự soạn: chấm đúng từng câu, luyện lẻ giữ trọn nhóm câu', async () => {
    const paper = await ok('GET', '/user/assessment/by-slug/toeic-doc-de-1', undefined, user.token);
    assert.equal(paper.durationSeconds, 4500);
    assert.equal(paper.isFree, true);
    const attempt = await ok('POST', '/user/assessment/start', { slug: 'toeic-doc-de-1' }, user.token);
    const rows = attempt.attemptQuestions?.length
      ? attempt.attemptQuestions
      : attempt.attemptSections.flatMap(section => section.attemptQuestions);
    assert.equal(rows.length, 100);
    assert.ok(!JSON.stringify(rows).includes('explanation":"'), 'lộ giải thích khi đang làm');
    const file = JSON.parse(readFileSync(new URL('../../src/assets/content/toeic-doc-01.json', import.meta.url), 'utf8'));
    const answers = new Map(
      file.items[0].groups.flatMap(group => group.questions).map(item => [`${item.prompt}|${item.options}`, 'ABCD'[item.answer]]),
    );
    // Máy chủ giới hạn 10 lượt mỗi giây nên chỉ gửi 8 câu trải đều đề: 6 câu đúng, 2 câu sai.
    for (const [index, row] of rows.filter((_, i) => i % 13 === 0).entries()) {
      await new Promise(done => setTimeout(done, 150));
      const { prompt, options } = row.questionSnapshotJson;
      const right = answers.get(`${prompt}|${options.map(option => option.content)}`);
      assert.ok(right, prompt);
      const optionKey = index < 6 ? right : right === 'A' ? 'B' : 'A';
      await ok('POST', `/user/assessment/attempts/${attempt.id}/answers`, { attemptQuestionId: row.id, answerJson: { optionKey } }, user.token);
    }
    await ok('POST', `/user/assessment/attempts/${attempt.id}/submit`, {}, user.token);
    const done = await ok('GET', `/user/assessment/attempts/${attempt.id}/result`, undefined, user.token);
    assert.equal(Number(done.totalScore), 6, JSON.stringify(done).slice(0, 400));

    const drill = await ok('POST', '/user/question/practice/start', { examTypeId: paper.examTypeId, limit: 20 }, user.token);
    assert.ok(drill.items.length > 10 && drill.items.length <= 20);
    const groups = drill.items.map(item => item.questionGroupId || item.id);
    const runs = groups.filter((id, index) => id !== groups[index - 1]);
    assert.equal(new Set(runs).size, runs.length, 'câu cùng đoạn đọc bị tách rời');

    const whole = await ok('POST', '/user/question/practice/start', { assessmentId: paper.id }, user.token);
    assert.deepEqual(whole.items.map(item => item.id), rows.map(row => row.questionId));
  });
});
