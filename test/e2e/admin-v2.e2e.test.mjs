/** Quản trị 2.0. Cần nạp nội dung trước: node dist/seed/content --publish */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { adminToken, call, newUser, ok, play, refused, uid } from './helpers.mjs';

let admin;
let learner;
let editor;
let course;

/** Tạo nhân viên chỉ có đúng những quyền được nêu. */
async function staff(name, permissionCodes) {
  const user = await newUser(name);
  const code = `${name}-${uid}`.toUpperCase();
  const created = await call('POST', '/admin/roles', { code, name: code, permissionCodes }, admin);
  assert.ok([200, 201].includes(created.status), JSON.stringify(created.json));
  const { json } = await call('POST', '/admin/roles/pagination', { skip: 0, take: 200, where: {} }, admin);
  const role = json.data.find(row => row.code === code);
  const assigned = await call('POST', '/admin/roles/assign-user', { userId: user.id, roleId: role.id }, admin);
  assert.ok([200, 201].includes(assigned.status), JSON.stringify(assigned.json));
  const login = await ok('POST', '/admin/auth/login', { email: user.email, password: user.password });
  return { ...user, token: login.accessToken };
}

before(async () => {
  admin = await adminToken();
  learner = await newUser('hocvien');
  editor = await staff('bientap', ['content.view', 'content.edit']);
  course = (await ok('GET', '/admin/course-builder/courses', undefined, admin)).find(row => row.slug === 'tieng-anh');
});

describe('Phân quyền', () => {
  test('quyền theo khu vực: xem được phần mình, không chạm được phần khác', async () => {
    await ok('GET', '/admin/course-builder/courses', undefined, editor.token);
    await refused(403, null, 'GET', '/admin/system/settings', undefined, editor.token);
    await refused(403, null, 'POST', '/admin/users/pagination', {}, editor.token);
    await refused(403, null, 'POST', `/admin/course-builder/courses/${course.id}/publish`, {}, editor.token);
    await refused(401, null, 'GET', '/admin/system/settings');
    await refused(403, null, 'GET', '/admin/system/settings', undefined, learner.token);
    const matrix = await ok('GET', '/admin/roles/permission-matrix', undefined, admin);
    assert.ok(matrix.some(row => row.review === 'content.review'));
  });
});

describe('Soạn, duyệt, xuất bản', () => {
  let exercise;

  test('soạn câu: sai cấu trúc bị từ chối, đúng thì lưu nháp', async () => {
    const tree = await ok('GET', `/admin/course-builder/courses/${course.id}/tree`, undefined, editor.token);
    const lesson = tree.sections[0].units[0].lessons[0];
    const items = await call('POST', '/admin/content/items/pagination', { skip: 0, take: 1, where: { language: 'en', kind: 'word' } }, editor.token);
    const body = {
      lessonId: lesson.id,
      type: 'E02',
      itemIds: [items.json.data[0].id],
      explanationVi: 'Câu chào cơ bản.',
      payload: { prompt: 'Hello', options: [{ text: 'Xin chào', correct: true }, { text: 'Tạm biệt', correct: false }] },
    };
    const bad = await refused(400, null, 'POST', '/admin/course-builder/exercises', { ...body, payload: { prompt: 'Hello', options: [] } }, editor.token);
    assert.ok(bad.errors.issues.length);
    exercise = await ok('POST', '/admin/course-builder/exercises', body, editor.token);
    assert.equal(exercise.status, 'DRAFT');
  });

  test('gửi duyệt, người soạn không tự duyệt, trả lại rồi duyệt', async () => {
    await ok('POST', '/admin/course-builder/submit', { type: 'exercise', id: exercise.id }, editor.token);
    const find = async status =>
      (await call('POST', '/admin/content/review/pagination', { skip: 0, take: 200, where: { status } }, admin)).json.data.find(row => row.targetId === exercise.id);
    let row = await find('PENDING');
    await refused(403, null, 'POST', `/admin/content/review/${row.id}/approve`, {}, editor.token);
    const detail = await ok('GET', `/admin/content/review/${row.id}`, undefined, admin);
    assert.equal(detail.canApprove, true);
    assert.equal(detail.preview.payload.correctKey.length, 1);
    await ok('POST', `/admin/content/review/${row.id}/reject`, { comment: 'Thêm một lựa chọn' }, admin);
    await ok('PATCH', `/admin/course-builder/exercises/${exercise.id}`, { payload: { prompt: 'Hello', options: [{ text: 'Xin chào', correct: true }, { text: 'Tạm biệt', correct: false }, { text: 'Cảm ơn', correct: false }] } }, editor.token);
    await ok('POST', '/admin/course-builder/submit', { type: 'exercise', id: exercise.id }, editor.token);
    row = await find('PENDING');
    await ok('POST', `/admin/content/review/${row.id}/approve`, {}, admin);
  });

  test('xuất bản: người học mới thấy bản mới, khôi phục được bản cũ', async () => {
    const preview = await ok('GET', `/admin/course-builder/courses/${course.id}/publish-preview`, undefined, admin);
    assert.equal(preview.added, 1, JSON.stringify(preview));
    assert.deepEqual(preview.blockers, []);
    await ok('POST', `/admin/course-builder/courses/${course.id}/publish`, { note: 'Kiểm thử', rolloutPercent: 100 }, admin);
    await ok('POST', '/user/learn/me/courses', { courseId: course.id }, learner.token);
    const path = await ok('GET', '/user/learn/path', undefined, learner.token);
    const session = await ok('POST', '/user/sessions', { type: 'LESSON', lessonId: path.sections[0].units[0].lessons[0].id }, learner.token);
    assert.ok(session.exercises.some(row => row.id === exercise.id), 'câu mới phải có trong bài');
    await play(session, learner.token);
    const versions = await call('POST', '/admin/course-builder/versions/pagination', { skip: 0, take: 10, where: { courseId: course.id } }, admin);
    const old = versions.json.data.find(row => row.status === 'SUPERSEDED');
    await ok('POST', `/admin/course-builder/versions/${old.id}/restore`, {}, admin);
    await ok('DELETE', `/admin/course-builder/exercises/${exercise.id}`, undefined, admin).catch(() => null);
  });

  test('AI sinh nháp: câu hỏng bị loại, câu nhận vào hàng duyệt', async () => {
    const tree = await ok('GET', `/admin/course-builder/courses/${course.id}/tree`, undefined, admin);
    const unit = tree.sections[0].units[0];
    const { jobId } = await ok('POST', '/admin/course-builder/ai-draft', { unitId: unit.id, lessonId: unit.lessons[0].id, counts: { E02: 1 }, note: '' }, admin);
    let job;
    for (let i = 0; i < 50; i++) {
      job = await ok('GET', `/admin/course-builder/ai-draft/jobs/${jobId}`, undefined, admin);
      if (['DONE', 'FAILED'].includes(job.status)) break;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    assert.equal(job.status, 'DONE', JSON.stringify(job));
    assert.ok(job.items.length >= 1);
    await ok('POST', `/admin/course-builder/ai-draft/jobs/${jobId}/accept`, { itemIds: [job.items[0].id] }, admin);
  });
});

describe('Nhập nhanh và nháp hàng loạt', () => {
  test('nháp từ vựng chưa lưu, nhập xong thì bị báo đã có', async () => {
    const draft = { topic: 'Du lịch', level: 'A2', count: 3, avoid: ['ticket'] };
    const { items } = await ok('POST', '/admin/vocabulary/words/draft', draft, admin);
    assert.equal(items.length, 3);
    assert.equal(items[0].partOfSpeech, '', 'từ loại lạ phải để trống cho người soạn chọn');
    const headwords = items.map(item => item.headword);
    assert.deepEqual(await ok('POST', '/admin/vocabulary/words/existing', { headwords }, admin), []);
    const rows = items.map((item, i) => ({ headword: item.headword, partOfSpeech: 'noun', meaningVi: item.meaningVi, definitionEn: item.definitionEn, rowIndex: i + 1 }));
    const saved = await ok('POST', '/admin/vocabulary/words/import', { items: rows }, admin);
    assert.equal(saved.success, 3, JSON.stringify(saved));
    const found = await ok('POST', '/admin/vocabulary/words/existing', { headwords: [headwords[0].toUpperCase()] }, admin);
    assert.equal(found.length, 1);
    await refused(403, null, 'POST', '/admin/vocabulary/words/draft', draft, editor.token);
    assert.notEqual((await call('POST', '/admin/vocabulary/words/draft', { ...draft, count: 50 }, admin)).status, 200);
  });

  test('nháp câu hỏi bỏ câu hỏng, nhập được câu điền khuyết', async () => {
    const { items, skipped } = await ok('POST', '/admin/question/questions/draft', { topic: 'Hiện tại đơn', level: 'A2', count: 2, questionType: 'SINGLE_CHOICE' }, admin);
    assert.equal(items.length, 1);
    assert.equal(skipped, 1);
    assert.equal(items[0][`option${items[0].correctKeys}`], 'goes');
    const examTypeCode = (await call('GET', '/admin/question/lookups/exam-types', undefined, admin)).json[0].code;
    const { json: saved } = await call('POST', '/admin/question/questions/import', {
      items: [
        { ...items[0], examTypeCode, rowIndex: 1 },
        { examTypeCode, questionType: 'FILL_BLANK', prompt: `She ___ home ${uid}`, correctKeys: 'goes/walks', rowIndex: 2 },
        { examTypeCode, questionType: 'SINGLE_CHOICE', prompt: `Thiếu đáp án ${uid}`, optionA: 'a', optionB: 'b', rowIndex: 3 },
      ],
    }, admin);
    const row = n => saved.results.find(item => item.rowIndex === n);
    assert.ok(row(1).success, JSON.stringify(saved));
    assert.equal(row(3).success, false);
    const question = await ok('GET', `/admin/question/questions/${row(2).id}`, undefined, admin);
    assert.deepEqual(question.correctAnswerJson.accepted, [['goes', 'walks']]);
  });
});

describe('Người dùng', () => {
  test('email che, xem đầy đủ thì có nhật ký', async () => {
    const page = await call('POST', '/admin/users/pagination', { skip: 0, take: 5, where: { keyword: learner.email } }, admin);
    assert.equal(page.json.total, 1);
    assert.ok(!JSON.stringify(page.json).includes(learner.email));
    const detail = await ok('GET', `/admin/users/${learner.id}`, undefined, admin);
    assert.equal(detail.courses.length, 1);
    assert.ok(detail.stats.xp > 0);
    assert.deepEqual(detail.loginMethods, ['EMAIL']);
    assert.equal((await ok('GET', `/admin/users/${learner.id}/email`, undefined, admin)).email, learner.email);
    const log = await call('POST', '/admin/system/audit-log/pagination', { skip: 0, take: 50, where: { action: 'VIEW', keyword: 'Xem email' } }, admin);
    assert.ok(log.json.data.some(row => row.entityId === learner.id));
  });

  test('tặng gói, khóa thì phiên cũ mất hiệu lực, mở khóa, xóa', async () => {
    const user = await newUser('tamkhoa');
    const granted = await ok('POST', `/admin/users/${user.id}/grant-plan`, { planCode: 'PLUS', days: 7, reason: 'kiểm thử' }, admin);
    assert.equal(granted.plan, 'PLUS');
    const plus = await call('POST', '/admin/users/pagination', { skip: 0, take: 50, where: { plan: 'PLUS' } }, admin);
    assert.ok(plus.json.data.some(row => row.id === user.id));
    await refused(400, null, 'POST', `/admin/users/${user.id}/suspend`, { reason: ' ' }, admin);
    await ok('POST', `/admin/users/${user.id}/suspend`, { reason: 'kiểm thử' }, admin);
    assert.ok([401, 403].includes((await call('GET', '/user/me/stats', undefined, user.token)).status));
    const login = await call('POST', '/user/auth/login', { email: user.email, password: user.password });
    assert.ok([401, 403].includes(login.status), JSON.stringify(login.json));
    await ok('POST', `/admin/users/${user.id}/unsuspend`, {}, admin);
    await ok('POST', '/user/auth/login', { email: user.email, password: user.password });
    const data = await ok('POST', `/admin/users/${user.id}/export-data`, {}, admin);
    assert.equal(data.account.email, user.email);
    await call('POST', `/admin/users/${user.id}/delete`, { reason: 'theo yêu cầu' }, admin);
    await refused(404, null, 'GET', `/admin/users/${user.id}`, undefined, admin);
  });

  test('không khóa được tài khoản quản trị toàn quyền', async () => {
    const me = await ok('GET', '/admin/auth/me', undefined, admin);
    await refused(400, null, 'POST', `/admin/users/${me.id}/suspend`, { reason: 'x' }, admin);
  });

  test('quên mật khẩu không cho biết email có tài khoản hay không', async () => {
    const a = await call('POST', '/admin/auth/forgot-password', { email: `khong-co-${uid}@example.com` });
    const b = await call('POST', '/admin/auth/forgot-password', { email: editor.email });
    assert.equal(a.status, 200);
    assert.equal(a.json.message, b.json.message);
    await refused(400, null, 'POST', '/admin/auth/reset-password', { token: 'sai', newPassword: 'MatKhauMoi@1' });
  });
});

describe('Vận hành', () => {
  test('tổng quan và phân tích', async () => {
    const summary = await ok('GET', '/admin/dashboard/summary', undefined, admin);
    assert.ok(summary.learnersToday >= 1);
    assert.ok(summary.lessonsCompletedToday >= 1);
    assert.ok(summary.recentReleases.length);
    const report = await ok('GET', '/admin/analytics?days=30', undefined, admin);
    assert.equal(report.funnel.length, 5);
    const thisWeek = report.cohorts.at(-1);
    assert.ok(thisWeek.newUsers > 0);
    assert.equal(thisWeek.d30, null, 'chưa đủ ngày thì để trống');
  });

  test('giải đấu: luật mới từ tuần sau, xem nhóm', async () => {
    const current = await ok('GET', '/admin/leagues/current', undefined, admin);
    assert.equal(current.tiers.length, 10);
    assert.ok(current.participants >= 1);
    await refused(400, null, 'PUT', '/admin/leagues/rules', { groupSize: 10, promoteCount: 7, demoteCount: 5 }, admin);
    const changed = await ok('PUT', '/admin/leagues/rules', { groupSize: 20 }, admin);
    assert.equal(changed.rules.groupSize, current.rules.groupSize);
    assert.equal(changed.nextRules.groupSize, 20);
    await ok('PUT', '/admin/leagues/rules', { groupSize: current.nextRules.groupSize }, admin);
    const groups = await call('POST', '/admin/leagues/groups/pagination', { skip: 0, take: 5, where: {} }, admin);
    const group = await ok('GET', `/admin/leagues/groups/${groups.json.data[0].id}`, undefined, admin);
    assert.equal(group.members[0].rank, 1);
    await refused(400, null, 'POST', `/admin/leagues/groups/${group.id}/recompute`, {}, admin);
  });

  test('nhiệm vụ: thêm, sửa, tắt', async () => {
    const body = { code: `T_${uid.toUpperCase()}`, title: 'Kiểm thử', period: 'DAILY', metric: 'LESSONS', targetCount: 2, rewardGems: 5, activeFrom: '2099-01-01' };
    const quest = await ok('POST', '/admin/quests', body, admin);
    await refused(400, null, 'POST', '/admin/quests', { ...body, title: 'Trùng' }, admin);
    assert.equal((await ok('PATCH', `/admin/quests/${quest.id}`, { targetCount: 3 }, admin)).targetCount, 3);
    await call('PUT', `/admin/quests/deactivate/${quest.id}`, {}, admin);
    const page = await call('POST', '/admin/quests/pagination', { skip: 0, take: 100, where: {} }, admin);
    assert.ok(!page.json.data.some(row => row.id === quest.id));
  });

  test('AI: chi phí, bản lời nhắc, chạy thử, dùng', async () => {
    const costs = await ok('GET', '/admin/ai/costs?days=7', undefined, admin);
    assert.equal(costs.daily.length, 7);
    assert.equal(costs.pricingConfigured, false);
    const { versions } = await ok('GET', '/admin/ai/prompts/explain', undefined, admin);
    const base = versions.at(-1);
    assert.equal(base.version, 0);
    await refused(400, null, 'POST', '/admin/ai/prompts/explain/versions', { content: `${base.content} {{matkhau}}` }, admin);
    const next = await ok('POST', '/admin/ai/prompts/explain/versions', { content: `${base.content} Viết thân thiện.` }, admin);
    assert.equal(next.versions[0].status, 'DRAFT');
    const active = await ok('POST', `/admin/ai/prompts/versions/${next.versions[0].id}/activate`, { rolloutPercent: 10 }, admin);
    assert.equal(active.versions[0].status, 'ROLLOUT');
  });

  test('cờ, cấu hình, tình trạng', async () => {
    const flag = await ok('POST', '/admin/system/flags', { key: `thu_${uid}`, name: 'Thử', enabled: true, audience: 'GROUP', allowEmails: [learner.email] }, admin);
    assert.equal(flag.audience, 'GROUP');
    assert.equal((await ok('GET', '/user/app-config', undefined, learner.token)).flags[flag.key], true);
    assert.equal((await ok('GET', '/user/app-config')).flags[flag.key], false);
    await ok('PATCH', `/admin/system/flags/${flag.key}`, { enabled: false }, admin);
    await refused(400, null, 'PUT', '/admin/system/settings', { minXpForStreakDay: -1 }, admin);
    const settings = await ok('PUT', '/admin/system/settings', { bannerText: 'Xin chào' }, admin);
    assert.equal(settings.bannerText, 'Xin chào');
    assert.equal(settings.voiceRetentionDays, null);
    await ok('PUT', '/admin/system/settings', { bannerText: '' }, admin);
    const health = await ok('GET', '/admin/system/health', undefined, admin);
    assert.equal(health.find(row => row.key === 'database').status, 'OK');
  });
});
