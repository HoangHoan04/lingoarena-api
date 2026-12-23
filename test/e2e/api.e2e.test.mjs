/**
 * Test e2e chạy trên API đang chạy thật (mặc định http://localhost:4300).
 *   1) node test/e2e/mock-ai-server.mjs &
 *   2) OPENAI_API_KEY=test OPENAI_BASE_URL=http://localhost:5055/v1 AI_DAILY_MESSAGE_LIMIT=3 node dist/main &
 *   3) ADMIN_BOOTSTRAP_PASSWORD=... node --test test/e2e/
 * Mỗi lần chạy tạo dữ liệu mới (email, mã lớp ngẫu nhiên), không cần dọn database.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, test, before } from 'node:test';
import { io } from 'socket.io-client';

const BASE = (process.env.E2E_API_URL || 'http://localhost:4300').replace(/\/$/, '');
const API = `${BASE}/api`;
const ADMIN_EMAIL = process.env.ADMIN_BOOTSTRAP_EMAIL || 'admin@lingoarena.com';
const ADMIN_PASSWORD = process.env.ADMIN_BOOTSTRAP_PASSWORD;
const uid = randomUUID().slice(0, 8);

async function call(method, path, { body, token } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}
const post = (path, body, token) => call('POST', path, { body, token });
const get = (path, token) => call('GET', path, { token });

async function registerAndLogin(prefix) {
  const email = `${prefix}-${uid}@example.com`;
  const password = 'Test@12345';
  const reg = await post('/user/auth/register', { email, password, fullName: `E2E ${prefix}` });
  assert.ok([200, 201].includes(reg.status), `register ${reg.status} ${JSON.stringify(reg.json)}`);
  const login = await post('/user/auth/login', { email, password });
  assert.equal(login.status, 200, JSON.stringify(login.json));
  return { email, password, token: login.json.data.accessToken };
}

let adminToken;
let student;

before(async () => {
  assert.ok(ADMIN_PASSWORD, 'Cần ADMIN_BOOTSTRAP_PASSWORD để chạy test e2e');
  const login = await post('/admin/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  assert.equal(login.status, 200, `admin login: ${JSON.stringify(login.json)}`);
  adminToken = login.json.data.accessToken;
  student = await registerAndLogin('student');
});

describe('Hạ tầng', () => {
  test('/health báo database up', async () => {
    const res = await fetch(`${BASE}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.database, 'up');
  });

  test('có header bảo mật của helmet', async () => {
    const res = await fetch(`${BASE}/health`);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-powered-by'), null);
  });
});

describe('Bảo mật tài khoản quản trị', () => {
  test('mật khẩu mặc định cũ admin123@ không đăng nhập được', async () => {
    const res = await post('/admin/auth/login', { email: ADMIN_EMAIL, password: 'admin123@' });
    assert.notEqual(res.status, 200);
  });

  test('người dùng thường không gọi được API quản trị', async () => {
    const res = await post(
      '/admin/auth/users/pagination',
      { skip: 0, take: 10, where: {} },
      student.token,
    );
    assert.ok([401, 403].includes(res.status), `status ${res.status}`);
  });

  test('các route nội bộ đã gỡ không còn tồn tại', async () => {
    for (const path of [
      '/admin/cache/store',
      '/admin/email/test-send-mail',
      '/scale/every-minute',
    ]) {
      const res = await post(path, {});
      assert.ok([401, 403, 404].includes(res.status), `${path} -> ${res.status}`);
    }
  });
});

describe('Đăng ký, đăng nhập', () => {
  test('/user/auth/me trả đúng người dùng', async () => {
    const me = await get('/user/auth/me', student.token);
    assert.equal(me.status, 200);
    assert.equal(me.json.data.email, student.email);
  });

  test('sai mật khẩu bị từ chối', async () => {
    const res = await post('/user/auth/login', {
      email: student.email,
      password: 'wrong-password',
    });
    assert.notEqual(res.status, 200);
  });
});

describe('Lớp học', () => {
  test('học viên vào lớp bằng mã', async () => {
    const me = await get('/admin/auth/me', adminToken);
    const teacherUserId = me.json?.data?.id;
    assert.ok(teacherUserId, `admin me: ${JSON.stringify(me.json)}`);
    const code = `E2E${uid}`.toUpperCase().slice(0, 12);
    const created = await post(
      '/admin/classroom',
      { name: `Lớp e2e ${uid}`, code, teacherUserId },
      adminToken,
    );
    assert.ok([200, 201].includes(created.status), JSON.stringify(created.json));
    const joined = await post('/user/classroom/join', { code }, student.token);
    assert.ok([200, 201].includes(joined.status), JSON.stringify(joined.json));
    const again = await post('/user/classroom/join', { code }, student.token);
    assert.ok(again.status < 500, `join lần 2 không được lỗi 500: ${again.status}`);
  });
});

describe('Trợ lý AI', () => {
  let conversationId;

  before(async () => {
    const persona = await post(
      '/admin/conversation/personas',
      {
        code: `E2E_${uid}`,
        name: 'Emma',
        title: 'Giáo viên giao tiếp',
        gender: 'FEMALE',
        accent: 'US',
        accentLabel: 'American',
        roleDescription: 'Friendly English tutor',
        personality: 'Warm, patient',
        welcomeMessage: 'Hi! How was your day?',
      },
      adminToken,
    );
    assert.ok(persona.json?.data?.id, JSON.stringify(persona.json));
    const session = await post(
      '/user/conversation/ai-sessions',
      { personaId: persona.json.data.id, topic: 'weekend' },
      student.token,
    );
    conversationId = session.json?.data?.id;
    assert.ok(conversationId, JSON.stringify(session.json));
  });

  test('AI trả lời kèm bản dịch và sửa lỗi ngữ pháp', async () => {
    const res = await post(
      `/user/conversation/conversations/${conversationId}/messages`,
      { content: 'I goed to the park yesterday' },
      student.token,
    );
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const reply = res.json.data.aiReply;
    assert.ok(reply?.content, `không có aiReply: ${JSON.stringify(res.json.data)}`);
    assert.ok(reply.translationVi);
    assert.match(reply.feedbackJson.correction, /went/);
    assert.ok(reply.feedbackJson.promptTokens > 0, 'phải ghi số token');
  });

  test('vượt giới hạn lượt trong ngày thì bị chặn', async () => {
    const limit = Number(process.env.AI_DAILY_MESSAGE_LIMIT || 3);
    let blocked = null;
    for (let i = 0; i < limit + 1 && !blocked; i++) {
      const res = await post(
        `/user/conversation/conversations/${conversationId}/messages`,
        { content: `message ${i}` },
        student.token,
      );
      if (res.status !== 200) blocked = res;
    }
    assert.ok(blocked, 'phải bị chặn khi vượt giới hạn');
    assert.match(String(blocked.json.message), /lượt/);
  });
});

describe('Socket.io', () => {
  const connect = auth =>
    new Promise(resolve => {
      const socket = io(BASE, { transports: ['websocket'], reconnection: false, auth });
      let settled = false;
      const done = result => {
        if (settled) return;
        settled = true;
        resolve(result); // resolve trước: close() bắn 'disconnect' ngay lập tức
        socket.close();
      };
      socket.on('disconnect', () => done('disconnected'));
      socket.on('connect_error', () => done('error'));
      setTimeout(() => done(socket.connected ? 'connected' : 'not-connected'), 2500);
    });

  test('không có token thì bị ngắt', async () => {
    assert.notEqual(await connect({}), 'connected');
  });

  test('có token hợp lệ thì giữ kết nối', async () => {
    assert.equal(await connect({ token: student.token }), 'connected');
  });
});

describe('Xoá tài khoản', () => {
  test('xoá tài khoản ẩn danh dữ liệu và vô hiệu token', async () => {
    const user = await registerAndLogin('delete');
    const wrong = await post(
      '/user/auth/delete-account',
      { confirmEmail: user.email, password: 'wrong' },
      user.token,
    );
    assert.notEqual(wrong.status, 200);
    const ok = await post(
      '/user/auth/delete-account',
      { confirmEmail: user.email, password: user.password },
      user.token,
    );
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    const relogin = await post('/user/auth/login', { email: user.email, password: user.password });
    assert.notEqual(relogin.status, 200);
    const me = await get('/user/auth/me', user.token);
    assert.equal(me.status, 401);
  });
});
