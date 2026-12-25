/** Đấu trường: kết thúc trận, Elo, phòng riêng, lời thách đấu, bảng xếp hạng. */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { adminToken, call, newUser, ok, refused, uid } from './helpers.mjs';

let admin;
let an;
let binh;
let chi;
let skill;
const examCode = `DT${uid}`.slice(0, 20);

async function made(path, body) {
  const res = await call('POST', path, body, admin);
  assert.ok([200, 201].includes(res.status), `${path}: ${JSON.stringify(res.json).slice(0, 400)}`);
  return res.json.data;
}
/** POST v1 trả 201, 2.0 trả 200. */
async function as(user, method, path, body) {
  const res = await call(method, path, body, user.token);
  assert.ok([200, 201].includes(res.status), `${path}: ${res.status} ${JSON.stringify(res.json).slice(0, 400)}`);
  return res.json.data;
}
const match = (user, id) => as(user, 'GET', `/user/arena/matches/${id}`);
const answer = (user, id, question, optionKey, timeTakenMs = 3000) =>
  as(user, 'POST', `/user/arena/matches/${id}/answers`, { arenaMatchQuestionId: question.id, answerJson: { optionKey }, timeTakenMs });
const side = (data, user) => data.participants.find(row => row.userId === user.id);

before(async () => {
  admin = await adminToken();
  [an, binh, chi] = [await newUser('dauan'), await newUser('daubinh'), await newUser('dauchi')];
  const type = await made('/admin/exam/types', { code: examCode, name: 'Đấu trường', scoreMin: 0, scoreMax: 10 });
  skill = await made('/admin/exam/skills', { examTypeId: type.id, code: 'DOC', name: 'Đọc' });
  for (const index of [1, 2]) {
    await made('/admin/question/questions', {
      examTypeId: type.id,
      examStructureId: skill.id,
      questionType: 'SINGLE_CHOICE',
      prompt: `Câu ${index} ${uid}`,
      options: [
        { optionKey: 'A', content: 'đúng', isCorrect: true },
        { optionKey: 'B', content: 'sai', isCorrect: false },
      ],
      correctAnswerJson: { optionKey: 'A' },
    });
  }
});

describe('Trận xếp hạng', () => {
  let id;

  test('hàng đợi ghép hai người, hủy được khi còn chờ', async () => {
    const lone = await as(chi, 'POST', '/user/arena/queue', { examSkillId: skill.id });
    const gone = await as(chi, 'DELETE', `/user/arena/queue/${lone.id}`);
    assert.equal(gone.status, 'CANCELLED');
    const first = await as(an, 'POST', '/user/arena/queue', { examSkillId: skill.id });
    assert.equal(first.status, 'WAITING');
    const second = await as(binh, 'POST', '/user/arena/queue', { examSkillId: skill.id });
    assert.equal(second.status, 'MATCHED');
    const polled = await as(an, 'GET', `/user/arena/queue/${first.id}`);
    id = polled.matchedMatchId;
    assert.equal(id, second.matchedMatchId);
  });

  test('chưa xong thì không đóng trận, không lộ đáp án đối thủ', async () => {
    const start = await match(an, id);
    assert.ok(!JSON.stringify(start).includes('correctAnswerJson"') && !JSON.stringify(start).includes('isCorrect'));
    assert.ok(!JSON.stringify(start).includes('@'), 'không lộ email');
    assert.equal(side(start, binh).eloBefore, 1000);
    const [one, two] = start.matchQuestions;
    const first = await answer(an, id, one, 'A');
    assert.equal(first.pointsAwarded, 95);
    const again = await answer(an, id, one, 'B');
    assert.equal(again.pointsAwarded, 95, 'trả lời lại không đổi câu đầu');
    await answer(an, id, two, 'A', 30000);
    const open = await as(an, 'POST', `/user/arena/matches/${id}/finish`, {});
    assert.equal(open.status, 'IN_PROGRESS');
    assert.equal(side(open, an).score, 145);
    const seen = await match(binh, id);
    assert.deepEqual(seen.matchQuestions.map(row => row.answers.length), [0, 0]);
    assert.equal(side(seen, an).score, 0, 'điểm câu chưa mở thì chưa thấy');
    await answer(binh, id, one, 'B');
    const half = await match(binh, id);
    const revealed = half.matchQuestions.find(row => row.id === one.id).answers;
    assert.deepEqual(revealed.map(row => row.optionKey).sort(), ['A', 'B']);
    assert.equal(side(half, an).score, 95);
    await answer(binh, id, two, 'A');
  });

  test('đóng một lần, Elo chỉ đổi một lần', async () => {
    const done = await as(an, 'POST', `/user/arena/matches/${id}/finish`, {});
    assert.equal(done.status, 'FINISHED');
    assert.deepEqual([side(done, an).eloChange, side(done, binh).eloChange], [16, -16]);
    await as(binh, 'POST', `/user/arena/matches/${id}/finish`, {});
    await as(an, 'POST', `/user/arena/matches/${id}/finish`, {});
    const rating = await as(an, 'GET', `/user/arena/me/rating?examSkillId=${skill.id}`);
    assert.deepEqual([rating.eloRating, rating.matchesPlayed, rating.wins], [1016, 1, 1]);
    await refused(404, null, 'GET', `/user/arena/matches/${id}`, undefined, chi.token);
  });

  test('đánh với máy không đổi Elo', async () => {
    for (const difficulty of ['EASY', 'HARD']) {
      const game = await as(an, 'POST', '/user/arena/practice-match', { examSkillId: skill.id, questionCount: 2, difficulty });
      assert.equal(game.participants.find(row => row.isBot).user.displayName, 'LingoBot');
      for (const question of game.matchQuestions) await answer(an, game.id, question, 'A');
      assert.equal((await match(an, game.id)).status, 'FINISHED');
    }
    await refused(400, null, 'POST', '/user/arena/practice-match', { examSkillId: skill.id, difficulty: 'MAX' }, an.token);
    const rating = await as(an, 'GET', `/user/arena/me/rating?examSkillId=${skill.id}`);
    assert.equal(rating.eloRating, 1016);
  });
});

describe('Phòng riêng và thách đấu', () => {
  test('mở phòng, vào bằng mã, chủ phòng bắt đầu', async () => {
    const room = await as(an, 'POST', '/user/arena/rooms', { examSkillId: skill.id });
    assert.match(room.code, /^\d{6}$/);
    assert.equal(room.status, 'WAITING');
    await refused(400, null, 'POST', `/user/arena/rooms/${room.id}/start`, {}, an.token);
    const wrong = String((Number(room.code) + 1) % 1000000).padStart(6, '0');
    await refused(404, null, 'POST', '/user/arena/rooms/join', { code: wrong }, binh.token);
    await refused(404, null, 'GET', `/user/arena/rooms/${room.id}`, undefined, chi.token);
    const joined = await as(binh, 'POST', '/user/arena/rooms/join', { code: room.code });
    assert.deepEqual([joined.status, joined.guest.userId, joined.isHost], ['READY', binh.id, false]);
    await refused(400, null, 'POST', '/user/arena/rooms/join', { code: room.code }, chi.token);
    await refused(400, null, 'POST', `/user/arena/rooms/${room.id}/start`, {}, binh.token);
    const started = await as(an, 'POST', `/user/arena/rooms/${room.id}/start`, {});
    const twice = await as(an, 'POST', `/user/arena/rooms/${room.id}/start`, {});
    assert.equal(started.status, 'STARTED');
    assert.equal(twice.matchId, started.matchId);
    const seen = await as(binh, 'GET', `/user/arena/rooms/${room.id}`);
    assert.equal((await match(binh, seen.matchId)).matchMode, 'FRIENDLY');
  });

  test('khách rời phòng, chủ đóng phòng', async () => {
    const room = await as(an, 'POST', '/user/arena/rooms', { examSkillId: skill.id });
    await as(binh, 'POST', '/user/arena/rooms/join', { code: room.code });
    await as(binh, 'DELETE', `/user/arena/rooms/${room.id}`);
    assert.equal((await as(an, 'GET', `/user/arena/rooms/${room.id}`)).status, 'WAITING');
    await as(an, 'DELETE', `/user/arena/rooms/${room.id}`);
    await refused(404, null, 'GET', `/user/arena/rooms/${room.id}`, undefined, an.token);
  });

  test('nhận và từ chối lời thách đấu', async () => {
    const send = () => as(an, 'POST', '/user/arena/challenges', { opponentUserId: binh.id, examSkillId: skill.id, message: 'Đấu không?' });
    const sent = await send();
    assert.equal((await send()).id, sent.id, 'gửi lại không tạo lời mời thứ hai');
    const [invite] = await as(binh, 'GET', '/user/arena/challenges');
    assert.deepEqual([invite.id, invite.person.userId, invite.message], [sent.id, an.id, 'Đấu không?']);
    await refused(404, null, 'POST', `/user/arena/challenges/${sent.id}/respond`, { accept: true }, an.token);
    await refused(404, null, 'GET', `/user/arena/challenges/${sent.id}`, undefined, chi.token);
    const { matchId } = await as(binh, 'POST', `/user/arena/challenges/${sent.id}/respond`, { accept: true });
    const state = await as(an, 'GET', `/user/arena/challenges/${sent.id}`);
    assert.deepEqual([state.status, state.matchId], ['ACCEPTED', matchId]);
    const next = await send();
    await as(binh, 'POST', `/user/arena/challenges/${next.id}/respond`, { accept: false });
    assert.equal((await as(an, 'GET', `/user/arena/challenges/${next.id}`)).status, 'DECLINED');
  });
});

describe('Bảng xếp hạng', () => {
  const board = (user, query) => as(user, 'GET', `/user/leaderboard/snapshots?${query}`);

  test('Elo theo kỳ thi, đánh dấu dòng của mình, có tên và không có email', async () => {
    for (const period of ['ALL_TIME', 'MONTHLY', 'WEEKLY']) {
      const rows = await board(an, `boardType=ARENA_ELO&period=${period}&examCode=${examCode}`);
      assert.deepEqual(rows.map(row => [row.rank, row.userId, row.score, row.isMe]), [
        [1, an.id, 1016, true],
        [2, binh.id, 984, false],
      ]);
      assert.ok(rows[0].person.name && !JSON.stringify(rows).includes('@'));
    }
  });

  test('điểm học theo tuần; người tắt công khai thì không có tên', async () => {
    const has = async query => (await board(an, query)).some(row => row.userId === binh.id);
    for (const period of ['ALL_TIME', 'MONTHLY', 'WEEKLY']) assert.equal(await has(`boardType=STUDY_POINTS&period=${period}`), true, period);
    const settings = await ok('GET', '/user/settings', undefined, binh.token);
    await ok('PUT', '/user/settings', { privacy: { ...settings.privacy, publicLeaderboard: false } }, binh.token);
    assert.equal(await has('boardType=STUDY_POINTS&period=WEEKLY'), false);
    assert.equal(await has(`boardType=ARENA_ELO&examCode=${examCode}`), false);
    const guest = await call('GET', '/user/leaderboard/snapshots');
    assert.equal(guest.status, 200);
    assert.ok(guest.json.data.every(row => row.isMe === false));
  });
});
