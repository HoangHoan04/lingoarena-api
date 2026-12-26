/** Trợ lý AI, bảo mật tài khoản, tùy chọn thông báo, phiếu hỗ trợ. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, describe, test } from 'node:test';
import { adminToken, call, newUser, ok, refused, uid } from './helpers.mjs';

let admin;
let user;
let other;

async function done(method, path, body, token) {
  const res = await call(method, path, body, token);
  assert.ok([200, 201].includes(res.status), `${path}: ${res.status} ${JSON.stringify(res.json).slice(0, 500)}`);
  return res.json.data;
}
const oauth = email => ok('POST', '/user/auth/google-login', { idToken: `mock-${email}` });
const inbox = (token, where = {}) => done('POST', '/user/notification/me/pagination', { skip: 0, take: 20, where }, token);

before(async () => {
  admin = await adminToken();
  user = await newUser('tk-chinh');
  other = await newUser('tk-khac');
});

describe('Trợ lý AI', () => {
  const ask = (id, content, token = user.token) => call('POST', `/user/assistant/chats/${id}/messages`, { content, context: { path: '/learn', title: 'Học' } }, token);
  let chat;
  let answer;

  test('mở cuộc mới, hỏi tiếp có nhớ mạch', async () => {
    let res = await ask('new', 'Câu một');
    assert.ok([200, 201].includes(res.status), JSON.stringify(res.json));
    ({ chat } = res.json.data);
    assert.equal(chat.title, 'Câu một');
    assert.deepEqual(res.json.data.messages.map(row => [row.role, row.content]), [['user', 'Câu một'], ['assistant', 'Trả lời đầu']]);
    res = await ask(chat.id, 'Câu hai');
    assert.equal(res.json.data.messages[1].content, 'Trả lời tiếp');
    assert.equal(res.json.data.remaining, 3);
    answer = res.json.data.messages[1];
    const detail = await ok('GET', `/user/assistant/chats/${chat.id}`, undefined, user.token);
    assert.deepEqual(detail.messages.map(row => row.role), ['user', 'assistant', 'user', 'assistant']);
    assert.equal((await ok('GET', '/user/assistant/chats', undefined, user.token)).length, 1);
  });

  test('AI lỗi thì không lưu câu hỏi và trả lại lượt', async () => {
    const res = await ask(chat.id, 'làm hỏng');
    assert.equal(res.status, 503);
    assert.equal(res.json.errors.code, 'AI_UNAVAILABLE');
    assert.equal((await ok('GET', `/user/assistant/chats/${chat.id}`, undefined, user.token)).messages.length, 4);
    assert.equal((await ask(chat.id, 'Câu ba')).json.data.remaining, 2);
  });

  test('đánh giá, chỉ chủ xem được, nội dung sai bị từ chối', async () => {
    const path = `/user/assistant/messages/${answer.id}/rating`;
    assert.equal((await ok('PUT', path, { rating: 'UP' }, user.token)).rating, 'UP');
    assert.equal((await ok('PUT', path, { rating: null }, user.token)).rating, null);
    await refused(400, null, 'PUT', path, { rating: 'MEH' }, user.token);
    await refused(404, null, 'PUT', path, { rating: 'UP' }, other.token);
    await refused(404, null, 'GET', `/user/assistant/chats/${chat.id}`, undefined, other.token);
    assert.equal((await ask(chat.id, 'x', other.token)).status, 404);
    assert.equal((await ask('khong-phai-uuid', 'x')).status, 400);
    assert.equal((await ask('new', '  ')).status, 400);
  });

  test('hết lượt thì QUOTA_EXCEEDED', async () => {
    await ask(chat.id, 'Câu bốn');
    await ask(chat.id, 'Câu năm');
    const res = await ask(chat.id, 'Câu sáu');
    assert.equal(res.status, 403);
    assert.equal(res.json.errors.code, 'QUOTA_EXCEEDED');
  });

  test('xóa là mất hẳn', async () => {
    await refused(404, null, 'DELETE', `/user/assistant/chats/${chat.id}`, undefined, other.token);
    await ok('DELETE', `/user/assistant/chats/${chat.id}`, undefined, user.token);
    await refused(404, null, 'GET', `/user/assistant/chats/${chat.id}`, undefined, user.token);
  });
});

describe('Bảo mật tài khoản', () => {
  test('đăng xuất một thiết bị thì token của thiết bị đó hết tác dụng ngay', async () => {
    const agent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    const phone = await ok('POST', '/user/auth/login', { email: user.email, password: user.password }, undefined, { 'user-agent': agent });
    const mine = await ok('GET', '/user/auth/sessions', undefined, phone.accessToken);
    const current = mine.find(row => row.isCurrent);
    assert.deepEqual([current.device, current.os, current.browser], ['mobile', 'iOS', 'Safari']);
    assert.equal(mine.filter(row => row.isCurrent).length, 1);
    await refused(404, null, 'DELETE', `/user/auth/sessions/${current.id}`, undefined, other.token);
    await ok('DELETE', `/user/auth/sessions/${current.id}`, undefined, user.token);
    await refused(401, null, 'GET', '/user/auth/me', undefined, phone.accessToken);
    assert.notEqual((await call('POST', '/user/auth/refresh-token', { refreshToken: phone.refreshToken })).status, 200);
    await ok('GET', '/user/auth/me', undefined, user.token);
  });

  test('làm mới token vẫn là một phiên', async () => {
    const first = await ok('POST', '/user/auth/login', { email: other.email, password: other.password });
    const next = await done('POST', '/user/auth/refresh-token', { refreshToken: first.refreshToken });
    const count = (await ok('GET', '/user/auth/sessions', undefined, next.accessToken)).length;
    await ok('GET', '/user/auth/me', undefined, first.accessToken);
    assert.equal((await ok('GET', '/user/auth/sessions', undefined, first.accessToken)).length, count);
  });

  test('liên kết Google khác email rồi đăng nhập đúng tài khoản', async () => {
    const google = `gg-${uid}@example.com`;
    const rows = await done('POST', '/user/auth/identities/google', { idToken: `mock-${google}` }, user.token);
    assert.deepEqual([rows[0].provider, rows[0].email], ['google', google]);
    await refused(409, 'IDENTITY_TAKEN', 'POST', '/user/auth/identities/google', { idToken: `mock-${google}` }, other.token);
    await refused(409, 'IDENTITY_EXISTS', 'POST', '/user/auth/identities/google', { idToken: `mock-khac-${google}` }, user.token);
    assert.equal((await oauth(google)).user.id, user.id);
    // Đăng nhập bằng Google trùng email tài khoản không làm mất liên kết đã chọn.
    assert.equal((await oauth(user.email)).user.id, user.id);
    assert.equal((await ok('GET', '/user/auth/identities', undefined, user.token))[0].email, google);
    assert.deepEqual(await ok('DELETE', '/user/auth/identities/google', undefined, user.token), []);
  });

  test('không gỡ được cách đăng nhập duy nhất', async () => {
    const { accessToken } = await oauth(`chi-google-${uid}@example.com`);
    assert.equal((await ok('GET', '/user/auth/me', undefined, accessToken)).hasPassword, false);
    assert.equal((await ok('GET', '/user/auth/me', undefined, user.token)).hasPassword, true);
    await refused(400, 'LAST_LOGIN_METHOD', 'DELETE', '/user/auth/identities/google', undefined, accessToken);
    await done('POST', '/user/auth/identities/facebook', { accessToken: `mock-fb-${uid}@example.com` }, accessToken);
    assert.equal((await ok('DELETE', '/user/auth/identities/google', undefined, accessToken)).length, 1);
  });

  test('cập nhật hồ sơ không trả mật khẩu đã băm', async () => {
    const res = await call('PATCH', '/user/auth/profile', { fullName: 'Tên mới' }, user.token);
    assert.equal(res.json.data.profile.fullName, 'Tên mới');
    assert.ok(!JSON.stringify(res.json).includes('passwordHash'));
  });
});

describe('Thông báo', () => {
  test('tắt nhóm nào thì không nhận nhóm đó, chưa đặt thì vẫn nhận', async () => {
    const prefs = enabled => call('PUT', '/user/notification/me/preferences', { items: [{ channel: 'in_app', eventType: 'classroom', enabled }] }, user.token);
    const classroom = await done('POST', '/admin/classroom', { name: 'Lớp báo', code: `TB${uid}`, teacherUserId: other.id }, admin);
    await done('POST', '/user/classroom/join', { code: `TB${uid}` }, user.token);
    const post = title => ok('POST', `/user/classroom/${classroom.id}/announcements`, { title, content: 'x' }, other.token);
    const titles = async () => (await inbox(user.token, { group: 'classroom' })).map(row => row.title).join();
    await post('Tin một');
    assert.equal((await prefs(false)).status, 200);
    await post('Tin hai');
    assert.match(await titles(), /Tin một/);
    assert.doesNotMatch(await titles(), /Tin hai/);
    await prefs(true);
    await post('Tin ba');
    assert.match(await titles(), /Tin ba/);
    assert.equal((await inbox(user.token, { group: 'billing' })).length, 0);
    const [row] = await inbox(user.token, { isUnread: true });
    await ok('PUT', `/user/notification/read/${row.id}`, {}, user.token);
    assert.ok(!(await inbox(user.token, { isUnread: true })).some(item => item.id === row.id));
  });

  test('kênh và nhóm lạ bị từ chối', async () => {
    for (const item of [{ channel: '__proto__', eventType: 'x' }, { channel: 'in_app', eventType: '__proto__' }]) {
      await refused(400, null, 'PUT', '/user/notification/me/preferences', { items: [item] }, user.token);
    }
    await refused(400, null, 'POST', '/user/notification/me/pagination', { skip: 0, take: 5, where: { group: 'la' } }, user.token);
  });
});

describe('Phiếu hỗ trợ', () => {
  test('gửi kèm ảnh của mình, tự đóng, nhắn lại thì mở lại', async () => {
    const asset = ownerId => done('POST', '/admin/media/assets', { ownerId, assetType: 'IMAGE', storageKey: `sp-${ownerId}-${uid}`, publicUrl: 'https://example.com/a.png', originalFilename: 'a.png' }, admin);
    const [own, foreign] = [await asset(user.id), await asset(other.id)];
    const body = { category: 'OTHER', subject: 'Lỗi', message: 'Xem ảnh' };
    await refused(400, null, 'POST', '/user/support/tickets', { ...body, mediaAssetIds: [foreign.id] }, user.token);
    await refused(400, null, 'POST', '/user/support/tickets', { ...body, relatedOrderId: own.id }, user.token);
    let ticket = await done('POST', '/user/support/tickets', { ...body, mediaAssetIds: [own.id] }, user.token);
    assert.equal(ticket.messages[0].attachments[0].name, 'a.png');
    const seen = await ok('GET', `/admin/support/tickets/${ticket.id}`, undefined, admin);
    assert.equal(seen.messages[0].attachments[0].id, own.id);
    await refused(404, null, 'POST', `/user/support/tickets/${ticket.id}/close`, {}, other.token);
    ticket = await done('POST', `/user/support/tickets/${ticket.id}/close`, {}, user.token);
    assert.equal(ticket.status, 'CLOSED');
    ticket = await done('POST', `/user/support/tickets/${ticket.id}/messages`, { message: 'Vẫn lỗi', mediaAssetIds: [own.id] }, user.token);
    assert.equal(ticket.status, 'OPEN');
    assert.equal(ticket.messages[1].attachments.length, 1);
  });

  test('chỉ nhận ảnh', async () => {
    const form = new FormData();
    form.append('file', new Blob(['x'], { type: 'image/svg+xml' }), 'a.svg');
    const url = `${process.env.E2E_API_URL || 'http://localhost:4300'}/api/user/support/files`;
    const res = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${user.token}` }, body: form });
    assert.equal(res.status, 400);
  });
});

describe('Trò chơi, cài đặt nghe, sổ tay', () => {
  test('kỷ lục và XP, gửi lại không tính hai lần, có trần mỗi ngày', async () => {
    const play = (clientId, score, correct = 40) => done('POST', '/user/games/hangman/results', { clientId, score, correct, total: 40, durationSeconds: 60 }, other.token);
    const first = randomUUID();
    let res = await play(first, 100);
    assert.deepEqual([res.xp, res.best, res.isRecord], [10, 100, true]);
    res = await play(first, 100);
    assert.deepEqual([res.best, res.isRecord], [100, false]);
    assert.equal((await play(randomUUID(), 50)).isRecord, false);
    await play(randomUUID(), 60);
    res = await play(randomUUID(), 120);
    assert.deepEqual([res.xp, res.best, res.isRecord], [0, 120, true]);
    assert.deepEqual(await ok('GET', '/user/games/best', undefined, other.token), [{ gameId: 'hangman', best: 120, plays: 4 }]);
    await refused(400, null, 'POST', '/user/games/hangman/results', { clientId: 'x', score: 1, correct: 1, total: 1, durationSeconds: 1 }, other.token);
  });

  test('cài đặt nghe', async () => {
    const saved = await ok('PUT', '/user/settings', { listening: { level: 'hard', twice: true } }, user.token);
    assert.deepEqual(saved.listening, { level: 'hard', autoReveal: true, showVocab: true, twice: true, sounds: true });
    assert.equal((await ok('PUT', '/user/settings', { listening: { level: 'la' } }, user.token)).listening.level, 'hard');
  });

  test('từ tự thêm có câu ví dụ', async () => {
    await done('POST', '/user/vocabulary/me/notebook/custom', { word: 'resilient', meaningVi: 'kiên cường', example: 'She is resilient.' }, user.token);
    const row = (await ok('GET', '/user/vocabulary/me/notebook', undefined, user.token)).find(item => item.word === 'resilient');
    assert.equal(row.example, 'She is resilient.');
  });
});
