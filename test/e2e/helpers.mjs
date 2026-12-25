import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const BASE = (process.env.E2E_API_URL || 'http://localhost:4300').replace(/\/$/, '');
export const uid = randomUUID().slice(0, 8);

export async function call(method, path, body, token, headers = {}) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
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

/** Gọi và bắt buộc thành công, trả phần `data`. */
export async function ok(method, path, body, token, headers) {
  const res = await call(method, path, body, token, headers);
  assert.equal(res.status, 200, `${method} ${path}: ${res.status} ${JSON.stringify(res.json).slice(0, 600)}`);
  return res.json.data;
}

/** Gọi và bắt buộc bị từ chối với mã HTTP (và mã lỗi máy đọc nếu có). */
export async function refused(status, code, method, path, body, token, headers) {
  const res = await call(method, path, body, token, headers);
  assert.equal(res.status, status, `${method} ${path}: ${res.status} ${JSON.stringify(res.json).slice(0, 600)}`);
  if (code) assert.equal(res.json.errors?.code, code, JSON.stringify(res.json));
  return res.json;
}

export async function newUser(prefix) {
  const email = `${prefix}-${uid}@example.com`;
  const password = 'Test@12345';
  const reg = await call('POST', '/user/auth/register', { email, password, fullName: `E2E ${prefix}` });
  assert.ok([200, 201].includes(reg.status), JSON.stringify(reg.json));
  const { accessToken, user } = await ok('POST', '/user/auth/login', { email, password });
  return { email, password, token: accessToken, id: user.id };
}

export async function adminToken() {
  const data = await ok('POST', '/admin/auth/login', {
    email: process.env.ADMIN_BOOTSTRAP_EMAIL || 'admin@lingoarena.com',
    password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
  });
  return data.accessToken;
}

/** Câu trả lời đúng của một câu, đọc từ chính payload. */
export function rightAnswer({ type, payload }) {
  if (['E03', 'E04', 'E17'].includes(type)) {
    const target = payload.acceptedAnswers[0].toLowerCase().replace(/[.?!]/g, '');
    const left = [...payload.tiles];
    const tiles = [];
    let rest = target;
    while (rest.trim()) {
      const index = left
        .map((tile, i) => ({ i, text: tile.text.toLowerCase() }))
        .sort((a, b) => b.text.length - a.text.length)
        .find(tile => rest.trimStart().startsWith(tile.text));
      if (!index) break;
      tiles.push(left[index.i].text);
      left.splice(index.i, 1);
      rest = rest.trimStart().slice(index.text.length);
    }
    return { tiles };
  }
  if (type === 'E05' || type === 'E07' || payload.mode === 'type') return { text: payload.acceptedAnswers[0] };
  if (type === 'E09') return { mistakes: 0, timedOut: false };
  if (type === 'E13') return { keys: payload.questions.map(q => q.correctKey) };
  if (type === 'E16') return { completed: true, mistakes: 0 };
  return { key: payload.correctKey };
}

/** Làm trọn một phiên học. `wrong` là số câu đầu cố tình làm sai. */
export async function play(session, token, { wrong = 0 } = {}) {
  const events = [];
  for (const [i, exercise] of session.exercises.entries()) {
    let answer = rightAnswer(exercise);
    if (['E10', 'E11', 'E20'].includes(exercise.type)) {
      const text = exercise.type === 'E11' ? exercise.payload.sampleAnswers[0] : exercise.payload.prompt.text;
      const grade = await ok('POST', `/user/exercises/${exercise.id}/grade`, { sessionId: session.id, transcript: text, text }, token);
      answer = { gradeId: grade.gradeId };
    }
    if (i < wrong) answer = { skipped: true };
    events.push({ clientId: randomUUID(), exerciseId: exercise.id, answer, correct: i >= wrong, durationMs: 3000, attempt: 1 });
  }
  return { events, result: await ok('POST', `/user/sessions/${session.id}/complete`, { durationMs: 60000, events }, token) };
}
