/** Trang từ vựng công khai: chọn từ đủ kỹ, gộp từ loại, địa chỉ của từ ghép. Cần API và `dist/` cùng một cơ sở dữ liệu. */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { adminToken, call, ok, uid } from './helpers.mjs';

const run = promisify(execFile);
// Từ chỉ gồm chữ cái, vì từ điển công khai không nhận số.
const tail = [...uid].map(c => String.fromCharCode(97 + parseInt(c, 16))).join('');
const two = [
  { sentence: 'One example.', translation: 'Ví dụ một.' },
  { sentence: 'Two examples.', translation: 'Ví dụ hai.' },
];

test('trang từ vựng công khai', async () => {
  const admin = await adminToken();
  const make = async (headword, partOfSpeech, more = {}) => {
    const res = await call(
      'POST',
      '/admin/vocabulary/words',
      { headword, partOfSpeech, meaningVi: `nghĩa ${partOfSpeech}`, definitionEn: 'a test word', ipaUk: '/test/', cefrLevel: 'A1', skipAudio: true, examples: two, ...more },
      admin,
    );
    assert.ok([200, 201].includes(res.status), JSON.stringify(res.json));
  };
  const good = `ze ${tail}`;
  const thin = `zu${tail}`;
  await make(good, 'noun');
  await make(good, 'verb');
  await make(thin, 'noun', { examples: two.slice(0, 1) });
  await run('node', ['dist/seed/seo', '--limit', '100000']);

  const slug = `ze-${tail}`;
  const page = await ok('GET', `/user/seo/words/${slug}`);
  assert.equal(page.isIndexed, true);
  assert.deepEqual(page.entries.map(e => e.partOfSpeech).sort(), ['noun', 'verb']);
  assert.equal(page.entries[0].examples.length, 2);

  const poor = await ok('GET', `/user/seo/words/${thin}`);
  assert.equal(poor.isIndexed, false, 'từ thiếu ví dụ không được mở');

  const slugs = (await ok('GET', '/user/seo/words')).map(w => w.slug);
  assert.equal(slugs.filter(s => s === slug).length, 1, 'mỗi từ một địa chỉ');
  assert.ok(!slugs.includes(thin));
  assert.equal((await call('GET', `/user/seo/words/khong-co-${tail}`)).status, 404);
});
