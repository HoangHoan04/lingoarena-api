/** Nội dung nạp theo lô: truyện tranh, đơn vị mới trên đường học, nguồn và giấy phép. */
import assert from 'node:assert/strict';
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
});
