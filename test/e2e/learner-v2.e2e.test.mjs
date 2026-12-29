/** Luồng người học 2.0. Cần nạp nội dung trước: node dist/seed/content --publish */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { adminToken, call, newUser, ok, play, refused } from './helpers.mjs';

let lan;
let minh;
let admin;
let english;
let chinese;

before(async () => {
  [lan, minh, admin] = [await newUser('lan'), await newUser('minh'), await adminToken()];
  const courses = await ok('GET', '/user/learn/courses');
  english = courses.find(course => course.slug === 'tieng-anh');
  chinese = courses.find(course => course.slug === 'tieng-trung');
  assert.ok(english && chinese, 'Chưa nạp nội dung mở đầu');
  // Mở chấm bằng chữ nghe được: không cần đồng ý gửi giọng nói ra ngoài.
});

describe('Đường học và phiên học', () => {
  let path;
  let session;
  let finished;

  test('chọn khóa rồi thấy đường học, bài đầu mở, bài sau khóa', async () => {
    await refused(400, 'NO_COURSE', 'GET', '/user/learn/path', undefined, lan.token);
    const mine = await ok('POST', '/user/learn/me/courses', { courseId: english.id, goal: 'DAILY', dailyGoalXp: 20 }, lan.token);
    assert.equal(mine.isActive, true);
    path = await ok('GET', '/user/learn/path', undefined, lan.token);
    const [first, second] = path.sections[0].units;
    assert.equal(first.status, 'ACTIVE');
    assert.equal(first.lessons[0].status, 'CURRENT');
    assert.equal(first.lessons[1].status, 'LOCKED');
    assert.equal(second.status, 'LOCKED');
    await refused(400, 'LESSON_LOCKED', 'POST', '/user/sessions', { type: 'LESSON', lessonId: first.lessons[1].id }, lan.token);
  });

  test('làm một bài: chấm ở server, gửi lại không ghi hai lần, thiếu câu thì chưa xong', async () => {
    session = await ok('POST', '/user/sessions', { type: 'LESSON', lessonId: path.sections[0].units[0].lessons[0].id }, lan.token);
    const again = await ok('POST', '/user/sessions', { type: 'LESSON', lessonId: session.lessonId }, lan.token);
    assert.equal(again.id, session.id, 'bài dở phải được mở lại');
    await refused(400, 'SESSION_INCOMPLETE', 'POST', `/user/sessions/${session.id}/complete`, { durationMs: 1 }, lan.token);
    await refused(404, null, 'GET', `/user/sessions/${session.id}`, undefined, minh.token);
    const { events, result } = await play(session, lan.token);
    assert.equal(result.accuracy, 100, JSON.stringify(result.mistakes));
    assert.ok(result.xp > 0);
    assert.equal(result.streak.current, 1);
    assert.ok(result.newItems.length >= 4);
    finished = result;
    const repeat = await ok('POST', `/user/sessions/${session.id}/complete`, { durationMs: 1, events }, lan.token);
    assert.deepEqual(repeat, result);
    const recap = await ok('GET', `/user/sessions/${session.id}/recap`, undefined, lan.token);
    assert.ok(recap.every(row => row.correct));
  });

  test('XP vào mục tiêu ngày, giải đấu, nhiệm vụ', async () => {
    const home = await ok('GET', '/user/learn/home', undefined, lan.token);
    assert.equal(home.dailyGoal.xp, finished.xp + finished.bonusXp);
    assert.equal(home.streak.studiedToday, true);
    const league = await ok('GET', '/user/league/current', undefined, lan.token);
    assert.equal(league.joined, true);
    assert.equal(league.members.find(member => member.isMe).xp, home.dailyGoal.xp);
    const quests = await ok('GET', '/user/quests', undefined, lan.token);
    assert.equal(quests.daily.length, 3);
    const done = quests.daily.find(quest => quest.status === 'COMPLETED');
    if (done) {
      const claim = await ok('POST', `/user/quests/${done.id}/claim`, {}, lan.token);
      assert.equal(claim.gems, done.rewardGems);
      await refused(400, null, 'POST', `/user/quests/${done.id}/claim`, { again: 1 }, lan.token);
    }
    const stats = await ok('GET', '/user/me/stats', undefined, lan.token);
    assert.equal(stats.totalXp, home.dailyGoal.xp);
    assert.equal(stats.heatmap.length, 1);
    assert.ok(stats.badges.some(badge => badge.code === 'V2_LESSON_1'));
  });

  test('học hết đơn vị thì mở đơn vị sau, thi vượt, kiểm tra đơn vị', async () => {
    const units = path.sections[0].units;
    let last;
    for (const lesson of units[0].lessons.slice(1)) {
      const next = await ok('POST', '/user/sessions', { type: 'LESSON', lessonId: lesson.id }, lan.token);
      last = (await play(next, lan.token)).result;
      assert.equal(last.accuracy, 100, `${lesson.title}: ${JSON.stringify(last.mistakes)}`);
    }
    assert.equal(last.unitCompleted, true);
    assert.equal(last.unlockedUnitId, units[1].id);
    const unitTest = await ok('POST', '/user/sessions', { type: 'UNIT_TEST', unitId: units[0].id }, lan.token);
    assert.equal(unitTest.exercises.length, 12);
    assert.equal((await play(unitTest, lan.token)).result.passed, true);
    const jump = await ok('POST', '/user/sessions', { type: 'JUMP', unitId: units[3].id }, lan.token);
    const failed = await play(jump, lan.token, { wrong: 8 });
    assert.equal(failed.result.passed, false);
    const retry = await ok('POST', '/user/sessions', { type: 'JUMP', unitId: units[3].id }, lan.token);
    assert.equal((await play(retry, lan.token)).result.passed, true);
    const after = await ok('GET', '/user/learn/path', undefined, lan.token);
    assert.equal(after.sections[0].units[3].status, 'ACTIVE');
  });

  test('học tiếng Trung với cùng cơ chế', async () => {
    await ok('POST', '/user/learn/me/courses', { courseId: chinese.id }, minh.token);
    const zh = await ok('GET', '/user/learn/path', undefined, minh.token);
    for (const lesson of zh.sections[0].units[0].lessons) {
      const next = await ok('POST', '/user/sessions', { type: 'LESSON', lessonId: lesson.id }, minh.token);
      const { result } = await play(next, minh.token);
      assert.equal(result.accuracy, 100, `${lesson.title}: ${JSON.stringify(result.mistakes)}`);
    }
    const tips = await ok('GET', `/user/learn/units/${zh.sections[0].units[0].id}/tips`, undefined, minh.token);
    assert.ok(tips.blocks.length && tips.words[0].reading);
  });

  test('AI giải thích dùng lại câu đã sinh, báo lỗi câu', async () => {
    const exercise = session.exercises[0];
    const body = { sessionId: session.id, answer: { key: 'B' } };
    const first = await ok('POST', `/user/exercises/${exercise.id}/explain`, body, lan.token);
    assert.equal(first.source, 'ai');
    const second = await ok('POST', `/user/exercises/${exercise.id}/explain`, { ...body, retry: 1 }, lan.token);
    assert.equal(second.cached, true);
    assert.equal(second.remaining, first.remaining);
    await ok('POST', `/user/exercises/${exercise.id}/report`, { reason: 'UNNATURAL', note: 'nghe lạ' }, lan.token);
    const queue = await call('POST', '/admin/content/review/pagination', { skip: 0, take: 100, where: { status: 'REPORTED' } }, admin);
    assert.ok(queue.json.data.some(row => row.targetId === exercise.id));
  });
});

describe('Ôn tập', () => {
  test('thẻ mới có lịch, trả lời Quên thì hỏi lại', async () => {
    const summary = await ok('GET', '/user/review/summary', undefined, lan.token);
    assert.ok(summary.memory.total >= 8);
    const cards = await ok('GET', '/user/review/due?limit=5&ahead=true', undefined, lan.token);
    assert.ok(cards.length > 0);
    const again = await ok('POST', '/user/review/answer', { cardId: cards[0].cardId, rating: 'AGAIN' }, lan.token);
    assert.equal(again.requeue, true);
    const easy = await ok('POST', '/user/review/answer', { cardId: cards[1].cardId, rating: 'EASY' }, lan.token);
    assert.equal(easy.requeue, false);
    await refused(404, null, 'POST', '/user/review/answer', { cardId: cards[1].cardId, rating: 'EASY' }, minh.token);
    const done = await ok('POST', '/user/review/finish', { reviewed: 2, correct: 1, durationMs: 9000 }, lan.token);
    assert.ok(done.xp >= 0);
    const detail = await ok('GET', `/user/review/items/${cards[0].item.id}`, undefined, lan.token);
    assert.ok(detail.history.length > 0);
  });

  test('tra từ: tiếng Việt không dấu, pinyin, chữ Hán', async () => {
    for (const [q, expected] of [['ca phe', 'coffee'], ['xie xie', '谢谢'], ['xiexie', '谢谢'], ['谢谢', '谢谢']]) {
      const rows = await ok('GET', `/user/dictionary/search?q=${encodeURIComponent(q)}`);
      assert.ok(rows.some(row => row.text === expected), `${q}: ${JSON.stringify(rows.slice(0, 3))}`);
    }
    const item = await ok('GET', `/user/dictionary/lookup?text=${encodeURIComponent('你好')}&lang=zh-Hans`);
    assert.equal(item.reading, 'nǐ hǎo');
    assert.equal(item.chars.length, 2);
    const hanzi = await ok('GET', `/user/hanzi/${encodeURIComponent('好')}`);
    assert.equal(hanzi.hanViet, 'hảo');
    const found = await ok('GET', '/user/search?q=coffee');
    assert.ok(found.words.length);
  });
});

describe('Xếp lớp', () => {
  test('làm hết bài thích ứng rồi nhận chỗ học', async () => {
    const user = await newUser('xeplop');
    let step = await ok('POST', `/user/placement/${english.id}/start`, {}, user.token);
    assert.equal(step.exercise.payload.correctKey, undefined, 'không được lộ đáp án');
    const { id } = step;
    let count = 0;
    while (!step.done && count < 60) {
      step = await ok('POST', `/user/placement/${id}/answer`, { exerciseId: step.exercise.id, answer: { skipped: true }, durationMs: 1000 + count }, user.token);
      count++;
      await new Promise(resolve => setTimeout(resolve, 100)); // khóa dài thì nhiều câu, tránh bị chặn vì quá nhanh
    }
    assert.equal(step.done, true);
    const mine = await ok('POST', `/user/placement/${id}/accept`, { startFrom: 'RESULT' }, user.token);
    assert.equal(mine.isActive, true);
    const info = await ok('GET', `/user/placement/${english.id}`, undefined, user.token);
    assert.ok(info.retryAt);
  });
});

describe('Phát âm, viết, cài đặt', () => {
  test('phát âm: hết lượt miễn phí thì báo QUOTA_EXCEEDED', async () => {
    for (let i = 0; i < 5; i++) {
      const result = await ok('POST', '/user/pronunciation/assess', { text: 'think', lang: 'en', transcript: 'think', durationMs: i }, minh.token);
      assert.equal(result.method, 'transcript');
      assert.equal(result.words[0].score, undefined, 'so chữ thì không có điểm từng từ');
    }
    await refused(403, 'QUOTA_EXCEEDED', 'POST', '/user/pronunciation/assess', { text: 'think', lang: 'en', transcript: 'think' }, minh.token);
  });

  test('bài viết được chấm nền rồi báo thông báo', async () => {
    const created = await ok('POST', '/user/writing/submissions', { language: 'en', promptTitle: 'Giới thiệu', promptText: 'Write about you.', content: 'I goes to school every day.' }, lan.token);
    let row = created;
    for (let i = 0; i < 20 && ['PENDING', 'GRADING'].includes(row.status); i++) {
      await new Promise(resolve => setTimeout(resolve, 100));
      row = await ok('GET', `/user/writing/submissions/${created.id}`, undefined, lan.token);
    }
    assert.equal(row.status, 'GRADED');
    assert.deepEqual(row.result.highlights.map(item => item.text), ['I goes']);
    await refused(404, null, 'GET', `/user/writing/submissions/${created.id}`, undefined, minh.token);
    assert.ok((await ok('GET', '/user/notification/me/unread-count', undefined, lan.token)).count > 0);
  });

  test('cài đặt trộn từng phần, bỏ giá trị lạ; tải dữ liệu không lộ mật khẩu', async () => {
    const next = await ok('PUT', '/user/settings', { display: { theme: 'DARK' }, learning: { dailyGoalXp: 999 }, reminder: { time: '99:99' } }, lan.token);
    assert.equal(next.display.theme, 'DARK');
    assert.equal(next.learning.dailyGoalXp, 20);
    assert.equal(next.reminder.time, '20:30');
    const { json } = await call('GET', '/user/settings/export', undefined, lan.token);
    assert.equal(json.account.email, lan.email);
    assert.ok(json.data.answer_events.length > 0);
    assert.ok(!JSON.stringify(json).includes('passwordHash'));
  });
});

describe('Bạn bè, cửa hàng', () => {
  test('kết bạn bằng mã, cùng làm nhiệm vụ đôi', async () => {
    const { myCode } = await ok('GET', '/user/friends', undefined, lan.token);
    await ok('POST', '/user/friends/requests', { code: myCode }, minh.token);
    const { incoming } = await ok('GET', '/user/friends/requests', undefined, lan.token);
    await ok('PUT', `/user/friends/requests/${incoming[0].id}`, { accept: true }, lan.token);
    const { friends } = await ok('GET', '/user/friends', undefined, lan.token);
    assert.equal(friends.length, 2);
    assert.ok(!JSON.stringify(friends).includes('@example.com'), 'không được lộ email');
    await ok('POST', '/user/quests/pair/invite', { friendUserId: minh.id }, lan.token);
    const { pairInvites } = await ok('GET', '/user/quests', undefined, minh.token);
    await ok('POST', `/user/quests/pair/${pairInvites[0].id}/respond`, { accept: true }, minh.token);
    const { pair } = await ok('GET', '/user/quests', undefined, lan.token);
    assert.equal(pair.status, 'ACTIVE');
    const profile = await ok('GET', `/user/friends/profile/${minh.id}`, undefined, lan.token);
    assert.equal(profile.isFriend, true);
  });

  test('không đủ đá quý thì không mua được', async () => {
    const shop = await ok('GET', '/user/shop', undefined, minh.token);
    const icon = shop.items.find(item => item.code === 'APP_ICON');
    assert.equal(icon.canBuy, false);
    await refused(400, 'NOT_ENOUGH_GEMS', 'POST', '/user/shop/buy', { code: 'APP_ICON', variant: 'gold' }, minh.token);
  });
});

describe('Mua gói', () => {
  const secret = { authorization: `Apikey ${process.env.BANK_WEBHOOK_SECRET || 'ci-bank-secret'}` };
  let order;

  test('chưa có giá thì không bán', async () => {
    await refused(400, 'PLAN_NOT_FOR_SALE', 'POST', '/user/billing/orders', { planCode: 'PLUS', months: 1 }, lan.token);
  });

  test('đặt giá, tạo đơn, ngân hàng báo có thì kích hoạt đúng một lần', async () => {
    // Giá và tài khoản chỉ dùng cho bài kiểm thử, trả về trống ở cuối.
    await ok('PATCH', '/admin/billing/plans/PLUS', { priceMonth: 1000, priceYear: 10000 }, admin);
    await ok('PUT', '/admin/system/settings', { bank: { bankName: 'Test', bankBin: '970436', accountNumber: '0000', accountName: 'TEST' } }, admin);
    await ok('PATCH', '/admin/system/flags/billing', { enabled: true }, admin);
    order = await ok('POST', '/user/billing/orders', { planCode: 'PLUS', months: 1 }, lan.token);
    assert.equal(order.status, 'PENDING');
    assert.match(order.code, /^LA[2-9A-Z]{4}$/);
    assert.ok(order.bank.qrText.includes(order.code));
    const transfer = { id: Date.now(), transferType: 'in', transferAmount: 1000, accountNumber: '0000', content: `CT DEN ${order.code} chuyen tien` };
    await refused(401, null, 'POST', '/webhook/bank-transfer', transfer);
    const { json } = await call('POST', '/webhook/bank-transfer', transfer, undefined, secret);
    assert.equal(json.success, true, JSON.stringify(json));
    assert.equal((await ok('GET', `/user/billing/orders/${order.id}`, undefined, lan.token)).status, 'PAID');
    const mine = await ok('GET', '/user/billing/me', undefined, lan.token);
    assert.equal(mine.plan, 'PLUS');
    assert.equal(mine.usage.find(row => row.metric === 'aiExplain').limit, null);
    const again = await call('POST', '/webhook/bank-transfer', transfer, undefined, secret);
    assert.equal(again.json.ignored, 'duplicate');
    assert.equal((await ok('GET', '/user/billing/me', undefined, lan.token)).validUntil, mine.validUntil);
  });

  test('chuyển thiếu tiền thì chờ duyệt; hoàn tiền thì thu lại gói', async () => {
    const other = await ok('POST', '/user/billing/orders', { planCode: 'PLUS', months: 1 }, minh.token);
    await call('POST', '/webhook/bank-transfer', { id: `x${Date.now()}`, transferType: 'in', transferAmount: 500, content: other.code }, undefined, secret);
    assert.equal((await ok('GET', `/user/billing/orders/${other.id}`, undefined, minh.token)).status, 'REVIEW');
    await ok('POST', `/admin/billing/orders/${order.id}/refund`, { reason: 'kiểm thử' }, admin);
    assert.equal((await ok('GET', '/user/billing/me', undefined, lan.token)).plan, 'FREE');
    await ok('PATCH', '/admin/system/flags/billing', { enabled: false }, admin);
    await ok('PATCH', '/admin/billing/plans/PLUS', { priceMonth: null, priceYear: null }, admin);
    await ok('PUT', '/admin/system/settings', { bank: { bankName: '', bankBin: '', accountNumber: '', accountName: '' } }, admin);
  });
});
