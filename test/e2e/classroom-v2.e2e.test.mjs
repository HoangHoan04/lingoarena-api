/** Luyện thi, lỗi sai, lớp học và các trường bổ sung cho màn quản trị. */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { adminToken, call, newUser, ok, refused, uid } from './helpers.mjs';

const inDays = days => new Date(Date.now() + days * 86400000).toISOString();
const page = (where = {}) => ({ skip: 0, take: 20, where });

let admin;
let teacher;
let learner;
let outsider;
let exam;

/** POST trả 201 ở một số API v1. */
async function made(path, body, method = 'POST') {
  const res = await call(method, path, body, admin);
  assert.ok([200, 201].includes(res.status), `${path}: ${res.status} ${JSON.stringify(res.json).slice(0, 500)}`);
  return res.json.data;
}
const list = async (path, where) => {
  const res = await call('POST', path, page(where), admin);
  assert.ok([200, 201].includes(res.status), `${path}: ${JSON.stringify(res.json).slice(0, 500)}`);
  return res.json.data;
};

before(async () => {
  admin = await adminToken();
  teacher = await newUser('giaovien');
  learner = await newUser('hocsinh');
  outsider = await newUser('nguoingoai');
  [exam] = await list('/admin/exam/types/pagination', { code: 'HSK1' });
});

describe('Luyện thi', () => {
  let questions;
  let assessment;
  let attempt;
  let topic;

  before(async () => {
    topic = await made('/admin/question/topics', { code: `CD${uid}`, name: `Chủ đề ${uid}`, examTypeId: exam.id });
    const [skill] = await list('/admin/exam/structures/pagination', { examTypeId: exam.id, nodeType: 'SKILL' });
    const base = { examTypeId: exam.id, defaultPoints: 1, topicIds: [topic.id] };
    questions = [
      await made('/admin/question/questions', {
        ...base,
        questionType: 'FILL_BLANK',
        prompt: `She ___ to school and ___ home. ${uid}`,
        correctAnswerJson: { blanks: ['goes', 'walks'], accepted: [['goes', 'went'], ['walks', 'comes']] },
      }),
      await made('/admin/question/questions', {
        ...base,
        questionType: 'SINGLE_CHOICE',
        prompt: `Chọn từ đúng ${uid}`,
        options: [
          { optionKey: 'A', content: 'đúng', isCorrect: true },
          { optionKey: 'B', content: 'sai', isCorrect: false },
        ],
        correctAnswerJson: { optionKey: 'A' },
      }),
    ];
    assessment = await made('/admin/assessment', {
      examTypeId: exam.id,
      assessmentType: 'full_test',
      title: `Đề ${uid}`,
      slug: `de-${uid}`,
      durationSeconds: 600,
      status: 'PUBLISHED',
      showAnswersPolicy: 'AFTER_SUBMISSION',
      isFree: true,
    });
    await made('/admin/assessment/sections', { assessmentId: assessment.id, examStructureId: skill.id, title: 'Phần 1' });
    const detail = await ok('GET', `/admin/assessment/${assessment.id}`, undefined, admin);
    for (const [index, row] of questions.entries()) {
      await made('/admin/assessment/items', {
        assessmentSectionId: detail.sections[0].id,
        questionId: row.id,
        points: 5,
        sortOrder: index,
      });
    }
  });

  test('chấm tự động cộng đủ điểm; ô trống nhận mọi đáp án được liệt kê', async () => {
    const started = await call('POST', '/user/assessment/start', { assessmentId: assessment.id }, learner.token);
    assert.ok([200, 201].includes(started.status), JSON.stringify(started.json));
    attempt = started.json.data.attempt || started.json.data;
    const [blank, choice] = attempt.attemptQuestions;
    const save = (attemptQuestionId, answerJson) =>
      call('POST', `/user/assessment/attempts/${attempt.id}/answers`, { attemptQuestionId, answerJson }, learner.token);
    for (const [id, json] of [
      [blank.id, { blanks: ['went', 'Comes'] }],
      [choice.id, { optionKey: 'B' }],
    ]) {
      const res = await save(id, json);
      assert.ok([200, 201].includes(res.status), JSON.stringify(res.json));
    }
    const done = await call('POST', `/user/assessment/attempts/${attempt.id}/submit`, {}, learner.token);
    assert.ok([200, 201].includes(done.status), JSON.stringify(done.json));
    const res = await call('POST', '/user/assessment/me/attempts/pagination', page(), learner.token);
    assert.equal(res.json.total, 1);
    assert.equal(res.json.data[0].totalScore, 5);
    assert.equal(res.json.data[0].examCode, 'HSK1');
    await refused(401, null, 'POST', '/user/assessment/me/attempts/pagination', page());
    await refused(401, null, 'POST', '/user/assessment/start', { assessmentId: assessment.id });
  });

  test('câu sai vào sổ lỗi, luyện đúng một ngày chưa tính là xong', async () => {
    const summary = await ok('GET', '/user/learning/errors/summary', undefined, learner.token);
    assert.ok(JSON.stringify(summary).match(/[1-9]/), JSON.stringify(summary));
    const res = await call('POST', '/user/learning/errors', page(), learner.token);
    const [error] = res.json.data;
    assert.deepEqual([error.wrongText, error.correctedText], ['B. sai', 'A. đúng']);
    assert.equal(error.description, `Chọn từ đúng ${uid}`);
    const after = await ok('POST', `/user/learning/errors/${error.id}/practice`, { correct: true }, learner.token);
    assert.equal(after.remainingDays, 2);
    await refused(404, null, 'POST', `/user/learning/errors/${error.id}/practice`, { correct: true }, outsider.token);
  });

  test('quản trị xem bài làm, nơi dùng câu hỏi và số câu theo chủ đề', async () => {
    const [row] = await list('/admin/assessment/attempts/pagination', { assessmentId: assessment.id });
    assert.equal(row.user.id, learner.id);
    const review = await ok('GET', `/admin/assessment/attempts/${attempt.id}`, undefined, admin);
    assert.equal(review.answers.length, 2);
    assert.equal(review.answers[0].answerText, 'went; Comes');
    assert.equal(review.answers[0].isCorrect, true);
    assert.equal(review.answers[1].answerText, 'B. sai');
    assert.equal(review.answers[1].score, 0);
    const question = await ok('GET', `/admin/question/questions/${questions[1].id}`, undefined, admin);
    assert.deepEqual(question.usages, [{ assessmentId: assessment.id, title: `Đề ${uid}`, questionNumber: 2 }]);
    assert.deepEqual(question.stats, { attempts: 1, correctRate: 0 });
    const topics = await list('/admin/question/topics/pagination', { examTypeId: exam.id });
    const found = topics.find(item => item.id === topic.id);
    assert.equal(found.questionCount, 2);
    assert.equal(found.examType.id, exam.id);
    const pending = await made(`/admin/assessment/${assessment.id}/grade-pending`, {});
    assert.equal(pending.queued, 0);
  });
});

describe('Bài nói và hết giờ', () => {
  let skill;
  const learnerPost = (path, body) => call('POST', path, body, learner.token);

  async function speakingTest(name, durationSeconds) {
    const question = await made('/admin/question/questions', { examTypeId: exam.id, questionType: 'AUDIO_RECORD', prompt: `Giới thiệu bản thân ${name}` });
    const essay = await made('/admin/question/questions', { examTypeId: exam.id, questionType: 'ESSAY', prompt: `Viết ${name}` });
    const assessment = await made('/admin/assessment', { examTypeId: exam.id, assessmentType: 'full_test', title: name, slug: `${name}-${uid}`, durationSeconds, status: 'PUBLISHED', isFree: true });
    await made('/admin/assessment/sections', { assessmentId: assessment.id, examStructureId: skill.id, title: 'Nói' });
    const detail = await ok('GET', `/admin/assessment/${assessment.id}`, undefined, admin);
    for (const [sortOrder, row] of [question, essay].entries()) {
      await made('/admin/assessment/items', { assessmentSectionId: detail.sections[0].id, questionId: row.id, points: 10, sortOrder });
    }
    const { json } = await learnerPost('/user/assessment/start', { assessmentId: assessment.id });
    return { assessment, attempt: json.data };
  }

  before(async () => {
    [skill] = await list('/admin/exam/structures/pagination', { examTypeId: exam.id, nodeType: 'SKILL' });
  });

  test('ghi âm cần đồng ý, chỉ mình nghe lại được, xóa được', async () => {
    const { assessment, attempt } = await speakingTest('noi', 600);
    const [question] = attempt.attemptQuestions;
    const path = `/user/assessment/attempts/${attempt.id}/audio`;
    const body = { attemptQuestionId: question.id, audioBase64: Buffer.from('am thanh').toString('base64'), transcript: '我是学生' };
    await refused(403, 'VOICE_CONSENT_REQUIRED', 'POST', path, body, learner.token);
    const settings = await ok('GET', '/user/settings', undefined, learner.token);
    await ok('PUT', '/user/settings', { privacy: { ...settings.privacy, voiceConsent: true } }, learner.token);
    const saved = await ok('POST', path, body, learner.token);
    assert.equal(saved.transcript, '我是学生');
    const heard = await call('GET', `${path}/${question.id}`, undefined, learner.token);
    assert.equal(heard.json.raw, 'am thanh');
    await refused(404, null, 'GET', `${path}/${question.id}`, undefined, outsider.token);

    await learnerPost(`/user/assessment/attempts/${attempt.id}/submit`, {});
    const review = await ok('GET', `/admin/assessment/attempts/${attempt.id}`, undefined, admin);
    assert.equal(review.answers[0].answerText, '我是学生');
    assert.equal(review.answers[1].score, 0, 'câu viết bỏ trống được 0 điểm, không gửi AI');
    const pending = await made(`/admin/assessment/${assessment.id}/grade-pending`, {});
    assert.equal(pending.queued, 1);

    const recordings = await ok('GET', '/user/settings/recordings', undefined, learner.token);
    assert.equal(recordings.length, 1);
    await call('DELETE', '/user/settings/recordings', undefined, learner.token);
    await refused(404, null, 'GET', `${path}/${question.id}`, undefined, learner.token);
  });

  test('chấm tay bài nói, bài viết: quản trị và giáo viên của lớp', async () => {
    const classroom = await made('/admin/classroom', { code: `CH${uid}`, name: `Lớp chấm ${uid}`, teacherUserId: teacher.id });
    await call('POST', '/user/classroom/join', { code: `CH${uid}` }, learner.token);
    const { assessment, attempt } = await speakingTest('chamtay', 600);
    const task = await ok('POST', `/user/classroom/${classroom.id}/teach/assignments`, { title: 'Làm đề', assignmentType: 'assessment', resourceId: assessment.id, dueAt: inDays(2), maxScore: 10 }, teacher.token);
    const [spoken, written] = attempt.attemptQuestions;
    const answer = (id, text) => learnerPost(`/user/assessment/attempts/${attempt.id}/answers`, { attemptQuestionId: id, answerJson: { text } });
    await answer(spoken.id, '我是学生');
    await answer(written.id, 'Bài viết của tôi');
    const gradePath = id => `/admin/assessment/attempts/${attempt.id}/answers/${id}/grade`;
    await refused(400, null, 'PUT', gradePath(spoken.id), { score: 5 }, admin);
    await learnerPost(`/user/assessment/attempts/${attempt.id}/submit`, {});

    await refused(403, null, 'PUT', gradePath(spoken.id), { score: 5 }, learner.token);
    await refused(400, null, 'PUT', gradePath(spoken.id), { score: 11 }, admin);
    await refused(400, null, 'PUT', gradePath(spoken.id), { score: -1 }, admin);
    const first = await ok('PUT', gradePath(spoken.id), { score: 7.5, feedback: 'Phát âm rõ', criteria: [{ name: 'Phát âm', score: 4, max: 5 }] }, admin);
    assert.deepEqual([first.score, first.totalScore, first.isGraded], [7.5, 7.5, false]);
    const waiting = await list('/admin/assessment/attempts/pagination', { assessmentId: assessment.id, status: 'SUBMITTED' });
    assert.equal(waiting.length, 1);
    const review = await ok('GET', `/admin/assessment/attempts/${attempt.id}`, undefined, admin);
    assert.equal(review.answers[0].grading.graderType, 'TEACHER');
    assert.equal(review.answers[0].grading.criteria[0].name, 'Phát âm');
    assert.equal(review.answers[1].grading.graderType, null);

    const rows = await ok('GET', `/user/classroom/teach/assignments/${task.id}/submissions`, undefined, teacher.token);
    const submission = rows.find(row => row.person.userId === learner.id);
    assert.ok(submission.assessmentAttemptId, JSON.stringify(submission));
    const teachPath = `/user/classroom/teach/submissions/${submission.id}/attempt`;
    const before = await ok('GET', teachPath, undefined, teacher.token);
    assert.equal(before.answers.length, 2);
    assert.equal(before.suggestedScore, null);
    assert.ok(!('correctText' in before.answers[0]));
    await refused(404, null, 'GET', teachPath, undefined, outsider.token);
    await refused(404, null, 'PUT', `${teachPath}/answers/${written.id}/grade`, { score: 1 }, learner.token);
    const after = await ok('PUT', `${teachPath}/answers/${written.id}/grade`, { score: 5, feedback: 'Cần thêm ví dụ' }, teacher.token);
    assert.equal(after.totalScore, 12.5);
    assert.equal(after.suggestedScore, 6.25);
    const queue = await made(`/admin/assessment/${assessment.id}/grade-pending`, {});
    assert.equal(queue.queued, 0, 'AI không chấm đè điểm của giáo viên');

    const result = await call('GET', `/user/assessment/attempts/${attempt.id}/result`, undefined, learner.token);
    assert.equal(result.json.data.status, 'GRADED');
    assert.equal(result.json.data.attemptQuestions[1].grading.feedback, 'Cần thêm ví dụ');
    assert.deepEqual(result.json.data.sectionScores, []);
  });

  test('điểm quy đổi từng phần chỉ có khi đủ số câu như bảng của kỳ thi', async () => {
    const type = await made('/admin/exam/types', { code: `QD${uid}`.slice(0, 20), name: 'Quy đổi', scoreMin: 0, scoreMax: 9, scoreSchema: { sourceUrl: 'https://example.org/bang-diem', sections: { NGHE: { questionCount: 2, marks: [[1, 5], [2, 6]] } } } });
    const node = await made('/admin/exam/structures', { examTypeId: type.id, code: 'NGHE', name: 'Nghe', nodeType: 'SKILL' });
    const assessment = await made('/admin/assessment', { examTypeId: type.id, assessmentType: 'full_test', title: 'Quy đổi', slug: `quydoi-${uid}`, durationSeconds: 600, status: 'PUBLISHED', isFree: true });
    await made('/admin/assessment/sections', { assessmentId: assessment.id, examStructureId: node.id, title: 'Nghe' });
    const detail = await ok('GET', `/admin/assessment/${assessment.id}`, undefined, admin);
    for (const sortOrder of [0, 1]) {
      const question = await made('/admin/question/questions', { examTypeId: type.id, questionType: 'SINGLE_CHOICE', prompt: `Câu ${sortOrder} ${uid}`, options: [{ optionKey: 'A', content: 'đúng', isCorrect: true }, { optionKey: 'B', content: 'sai', isCorrect: false }], correctAnswerJson: { optionKey: 'A' } });
      await made('/admin/assessment/items', { assessmentSectionId: detail.sections[0].id, questionId: question.id, points: 1, sortOrder });
    }
    const { json } = await learnerPost('/user/assessment/start', { assessmentId: assessment.id });
    await learnerPost(`/user/assessment/attempts/${json.data.id}/answers`, { attemptQuestionId: json.data.attemptQuestions[0].id, answerJson: { optionKey: 'A' } });
    const done = await learnerPost(`/user/assessment/attempts/${json.data.id}/submit`, {});
    assert.deepEqual(done.json.data.sectionScores, [
      { skillCode: 'NGHE', correct: 1, total: 2, score: 5, nextScore: 6, nextCorrect: 2, isApproximate: true, sourceUrl: 'https://example.org/bang-diem' },
    ]);
  });

  test('HSK 2 đến 6 có đủ phần, tổng số câu khớp', async () => {
    for (const [code, total] of [['HSK2', 60], ['HSK4', 70], ['HSK5', 72], ['HSK6', 82]]) {
      const [type] = await list('/admin/exam/types/pagination', { code });
      const res = await call('POST', '/admin/exam/structures/pagination', { skip: 0, take: 50, where: { examTypeId: type.id } }, admin);
      const sum = nodeType => res.json.data.filter(row => row.nodeType === nodeType).reduce((n, row) => n + row.questionCount, 0);
      assert.deepEqual([sum('SKILL'), sum('PART')], [total, total], code);
    }
  });

  test('hết giờ thì bài tự nộp', async () => {
    const { attempt } = await speakingTest('hetgio', 1);
    await new Promise(resolve => setTimeout(resolve, 1200));
    await refused(400, null, 'POST', `/user/assessment/attempts/${attempt.id}/heartbeat`, {}, learner.token);
    const result = await call('GET', `/user/assessment/attempts/${attempt.id}/result`, undefined, learner.token);
    assert.equal(result.status, 200, JSON.stringify(result.json));
  });
});

describe('Phòng nói', () => {
  test('có tên người trong phòng; chủ phòng riêng vào lại không cần mật khẩu', async () => {
    const created = await call('POST', '/user/conversation/speaking-rooms', { title: `Phòng ${uid}`, isPrivate: true, password: 'matkhau1' }, teacher.token);
    const room = created.json.data;
    assert.equal(room.participants[0].person.userId, teacher.id);
    assert.equal(room.passwordHash, undefined);
    const join = `/user/conversation/speaking-rooms/${room.id}/join`;
    assert.ok([200, 201].includes((await call('POST', join, {}, teacher.token)).status));
    await refused(400, null, 'POST', join, {}, learner.token);
  });
});

describe('Lớp học', () => {
  let classroom;
  let task;
  let submissionId;

  before(async () => {
    classroom = await made('/admin/classroom', {
      name: `Lớp ${uid}`,
      code: `L${uid}`,
      teacherUserId: teacher.id,
      capacity: 1,
    });
    const joined = await call('POST', '/user/classroom/join', { code: `L${uid}` }, learner.token);
    assert.ok([200, 201].includes(joined.status), JSON.stringify(joined.json));
  });

  test('lớp đủ người thì báo rõ, người ngoài không xem được', async () => {
    const res = await call('POST', '/user/classroom/join', { code: `L${uid}` }, outsider.token);
    assert.equal(res.json.message, 'Lớp đã đủ người');
    await refused(404, null, 'GET', `/user/classroom/${classroom.id}/teach/overview`, undefined, learner.token);
    await refused(404, null, 'GET', `/user/classroom/${classroom.id}/announcements`, undefined, outsider.token);
  });

  test('bảng tin', async () => {
    await refused(404, null, 'POST', `/user/classroom/${classroom.id}/announcements`, { title: 'x', content: 'y' }, learner.token);
    await ok('POST', `/user/classroom/${classroom.id}/announcements`, { title: 'Nghỉ', content: 'Mai nghỉ' }, teacher.token);
    const [row] = await ok('GET', `/user/classroom/${classroom.id}/announcements`, undefined, learner.token);
    assert.equal(row.title, 'Nghỉ');
    assert.equal(row.author.userId, teacher.id);
  });

  test('giao bài, nộp, AI gợi ý, trả bài, không nộp lại được', async () => {
    const path = `/user/classroom/${classroom.id}/teach/assignments`;
    await refused(400, null, 'POST', path, { title: 'Sai', assignmentType: 'writing', dueAt: inDays(-1) }, teacher.token);
    await refused(400, null, 'POST', path, { title: 'Thiếu', assignmentType: 'unit', dueAt: inDays(1) }, teacher.token);
    task = await ok('POST', path, { title: 'Viết đoạn văn', assignmentType: 'writing', dueAt: inDays(2), maxScore: 10 }, teacher.token);
    assert.equal(task.total, 1);
    assert.equal(task.submitted, 0);

    const submit = () => call('POST', `/user/classroom/assignments/${task.id}/submit`, { contentText: 'I goes to school.' }, learner.token);
    const sent = await submit();
    assert.ok([200, 201].includes(sent.status), JSON.stringify(sent.json));
    const [row] = await ok('GET', `/user/classroom/teach/assignments/${task.id}/submissions`, undefined, teacher.token);
    submissionId = row.id;
    assert.equal(row.person.userId, learner.id);
    assert.equal(row.contentText, 'I goes to school.');

    const overview = await ok('GET', `/user/classroom/${classroom.id}/teach/overview`, undefined, teacher.token);
    assert.equal(overview.memberCount, 1);
    assert.equal(overview.pendingGrading, 1);

    await refused(404, null, 'POST', `/user/classroom/teach/submissions/${row.id}/suggest`, {}, learner.token);
    const hint = await ok('POST', `/user/classroom/teach/submissions/${row.id}/suggest`, {}, teacher.token);
    assert.equal(hint.available, true);
    assert.ok(hint.score >= 0 && hint.score <= 10);

    const grade = `/user/classroom/teach/submissions/${row.id}/grade`;
    await refused(400, null, 'PUT', grade, { score: 11 }, teacher.token);
    await ok('PUT', grade, { score: 8, feedback: 'Tốt', criteria: [{ name: 'Ngữ pháp', score: 4, max: 5 }] }, teacher.token);
    const mine = await ok('GET', `/user/classroom/assignments/${task.id}`, undefined, learner.token);
    assert.equal(mine.submission.score, 8);
    assert.equal(mine.submission.criteria[0].name, 'Ngữ pháp');
    assert.equal(mine.submission.aiSuggestion, undefined, 'người học không thấy gợi ý của AI');
    assert.equal((await submit()).status, 400);
  });

  test('nhắc học viên không gửi dồn dập, báo cáo tháng', async () => {
    const path = `/user/classroom/${classroom.id}/teach/remind`;
    await ok('POST', path, { userId: learner.id }, teacher.token);
    await refused(400, null, 'POST', path, { userId: learner.id, message: 'nữa' }, teacher.token);
    const report = await ok('GET', `/user/classroom/${classroom.id}/teach/report`, undefined, teacher.token);
    assert.equal(report.length, 1);
    assert.equal(report[0].onTimeRate, null, 'chưa bài nào tới hạn');
  });

  test('quản trị: tên giáo viên, sĩ số, tổ chức; học viên rời lớp', async () => {
    const organization = await made('/admin/organization', { code: `TC${uid}`, name: `Tổ chức ${uid}`, seatLimit: 1, billingAddress: 'Hà Nội' });
    assert.equal(organization.seatLimit, 1);
    assert.equal(organization.billingAddress, 'Hà Nội');
    const full = await made('/admin/organization/members', { organizationId: organization.id, userId: learner.id });
    assert.equal(full.seatUsed, 1);
    assert.equal(full.members[0].user.id, learner.id);
    await refused(400, null, 'POST', '/admin/organization/members', { organizationId: organization.id, userId: teacher.id }, admin);
    const empty = await made(`/admin/organization/members/${full.members[0].id}`, undefined, 'DELETE');
    assert.equal(empty.seatUsed, 0);

    await made(`/admin/classroom/${classroom.id}`, { name: `Lớp ${uid}`, code: `L${uid}`, teacherUserId: teacher.id, organizationId: organization.id }, 'PATCH');
    const [row] = await list('/admin/classroom/pagination', { organizationId: organization.id });
    assert.equal(row.memberCount, 1);
    assert.equal(row.teacher.id, teacher.id);
    assert.equal(row.organization.name, `Tổ chức ${uid}`);
    const detail = await ok('GET', `/admin/classroom/${classroom.id}`, undefined, admin);
    assert.equal(detail.assignments[0].submittedCount, 1);

    await ok('POST', `/user/classroom/${classroom.id}/leave`, {}, learner.token);
    await refused(404, null, 'GET', `/user/classroom/${classroom.id}`, undefined, learner.token);
  });
});

describe('Trường bổ sung cho màn quản trị cũ', () => {
  test('cấu trúc kỳ thi HSK 1 và rubric', async () => {
    const parts = await list('/admin/exam/structures/pagination', { examTypeId: exam.id, nodeType: 'SKILL' });
    assert.deepEqual(parts.map(item => item.questionCount), [20, 20]);
    assert.equal(exam.skillCount, 2);
    const rubric = await made('/admin/assessment/rubrics', { code: `R${uid}`, name: 'Bài viết', titleEn: 'Writing', description: 'Mô tả', examSkillId: parts[0].id });
    assert.equal(rubric.titleEn, 'Writing');
    const rows = await list('/admin/assessment/rubrics/pagination', { examSkillId: parts[0].id });
    assert.ok(rows.some(item => item.id === rubric.id));
  });

  test('từ vựng: kỳ thi, ghi chú trong bộ thẻ, nơi dùng', async () => {
    const word = await made('/admin/vocabulary/words', {
      headword: `tuvung${uid}`,
      partOfSpeech: 'noun',
      definitionEn: 'a word',
      meaningVi: 'từ',
      examTypeIds: [exam.id],
      skipAudio: true,
    });
    assert.equal(word.examTypes[0].name, 'HSK 1');
    const deck = await made('/admin/vocabulary/decks', { title: `Bộ ${uid}`, slug: `bo-${uid}` });
    const items = await call('PUT', `/admin/vocabulary/decks/${deck.id}/items`, { items: [{ vocabularyId: word.id, note: 'hay gặp' }] }, admin);
    assert.ok([200, 201].includes(items.status), JSON.stringify(items.json));
    assert.equal(items.json.data.words[0].note, 'hay gặp');
    const decks = await call('POST', '/user/vocabulary/decks/pagination', page({ examCode: 'HSK1' }), learner.token);
    const mine = decks.json.data.find(item => item.id === deck.id);
    if (mine) assert.ok(mine.progress);
    const detail = await ok('GET', `/admin/vocabulary/words/${word.id}`, undefined, admin);
    assert.equal(detail.decks[0].id, deck.id);
    assert.equal(detail.questionCount, 0);
  });

  test('khóa video: giá để trống được, khối mới, ngưng bài học', async () => {
    let course = await made('/admin/course', { code: `K${uid}`, slug: `k-${uid}`, title: 'Khóa', price: null, instructorName: 'Giảng viên' });
    assert.equal(course.price, null);
    assert.equal(course.instructorName, 'Giảng viên');
    course = await made('/admin/course/sections', { courseId: course.id, title: 'Chương 1' });
    course = await made('/admin/course/lessons', { courseSectionId: course.sections[0].id, title: 'Bài 1', lessonType: 'video' });
    const lesson = course.sections[0].lessons[0];
    course = await made('/admin/course/blocks', { lessonId: lesson.id, blockType: 'AUDIO', contentJson: { url: 'x' } });
    assert.equal(course.sections[0].lessons[0].blocks[0].blockType, 'AUDIO');
    await refused(400, null, 'POST', '/admin/course/blocks', { lessonId: lesson.id, blockType: 'KHAC', contentJson: {} }, admin);
    const row = (await list('/admin/course/pagination', { keyword: 'Khóa' })).find(item => item.id === course.id);
    assert.equal(row.lessonCount, 1);
    course = await made(`/admin/course/lessons/deactivate/${lesson.id}`, {}, 'PUT');
    assert.equal(course.sections[0].lessons.length, 0);
  });

  test('phiếu hỗ trợ: trạng thái được lưu và đếm', async () => {
    const res = await call('POST', '/user/support/tickets', { category: 'OTHER', subject: `Hỏi ${uid}`, message: 'Nội dung' }, learner.token);
    assert.ok([200, 201].includes(res.status), JSON.stringify(res.json));
    const id = res.json.data.id;
    await made(`/admin/support/tickets/${id}/messages`, { message: 'Chào bạn' });
    let ticket = await ok('GET', `/admin/support/tickets/${id}`, undefined, admin);
    assert.equal(ticket.status, 'IN_PROGRESS');
    assert.equal(ticket.user.plan, 'FREE');
    assert.equal(ticket.order, null);
    ticket = await made(`/admin/support/tickets/${id}/status`, { status: 'CLOSED' }, 'PATCH');
    assert.equal(ticket.status, 'CLOSED');
    await refused(400, null, 'PATCH', `/admin/support/tickets/${id}/status`, { status: 'LA' }, admin);
    const counts = await ok('GET', '/admin/support/tickets/counts', undefined, admin);
    assert.ok(counts.CLOSED >= 1);
    assert.equal(typeof counts.OPEN, 'number');
  });

  test('vai trò: thay toàn bộ, không tự gỡ của mình', async () => {
    const [student] = await list('/admin/roles/pagination', { code: 'student' });
    assert.equal(typeof student.userCount, 'number');
    const roles = await made(`/admin/roles/users/${outsider.id}`, { roleIds: [student.id] }, 'PUT');
    assert.deepEqual(roles.map(item => item.code), ['student']);
    const users = await list('/admin/auth/users/pagination', { keyword: outsider.email });
    assert.equal(users[0].roles[0].code, 'student');
    const accounts = await list('/admin/users/pagination', { keyword: outsider.email });
    assert.equal(accounts[0].roles[0].code, 'student');
    assert.deepEqual(await made(`/admin/roles/users/${outsider.id}`, { roleIds: [] }, 'PUT'), []);
  });

  test('thành tích, file, ngữ pháp', async () => {
    const badge = await made('/admin/gamification/achievements', { code: `H${uid}`, name: 'Huy hiệu', category: 'learning', conditionJson: { type: 'exams', value: 1 }, icon: 'medal', color: '#FFB71B' });
    assert.equal(badge.icon, 'medal');
    const asset = await made('/admin/media/assets', { assetType: 'IMAGE', storageKey: `k-${uid}`, publicUrl: `https://example.com/${uid}.png`, source: 'Tự chụp', license: 'CC0' });
    assert.equal(asset.license, 'CC0');
    assert.deepEqual(asset.usages, []);
    const topic = await made('/admin/grammar/topics', { title: `NP ${uid}`, slug: `np-${uid}` });
    const structure = await made('/admin/grammar/structures', { grammarTopicId: topic.id, title: 'Thì', formula: 'S + V', meaningVi: 'nghĩa' });
    assert.equal(structure.reviewStatus, 'PENDING');
    const approved = await made(`/admin/grammar/structures/${structure.id}/review`, { status: 'APPROVED' }, 'PUT');
    assert.equal(approved.reviewStatus, 'APPROVED');
    assert.ok(approved.reviewedAt);
    const grammar = await call('POST', '/user/grammar/topics/pagination', page({ keyword: `NP ${uid}` }), learner.token);
    assert.equal(grammar.json.data[0].masteryPercent, null);
  });
});

describe('Form quản trị lưu đủ trường', () => {
  /** Tạo, đọc lại, sửa, rồi gửi null để xóa; mỗi bước đọc từ máy chủ. */
  async function roundTrip({ create, detail, base, fields, method = 'PATCH' }) {
    const created = await made(create, { ...base, ...fields });
    const path = detail(created.id);
    const read = async () => {
      const row = await ok('GET', path, undefined, admin);
      return Object.fromEntries(Object.keys(fields).map(key => [key, row[key] ?? null]));
    };
    assert.deepEqual(await read(), fields, `${create}: tạo`);
    const changed = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, typeof value === 'number' ? value + 1 : `${value} 2`]));
    await made(path, { ...base, ...changed }, method);
    assert.deepEqual(await read(), changed, `${create}: sửa`);
    await made(path, base, method);
    assert.deepEqual(await read(), changed, `${create}: không gửi thì giữ nguyên`);
    const cleared = Object.fromEntries(Object.keys(fields).map(key => [key, null]));
    await made(path, { ...base, ...cleared }, method);
    assert.deepEqual(await read(), cleared, `${create}: gửi null thì xóa`);
    return created;
  }
  const structure = { durationSeconds: 600, questionCount: 12, instructions: 'Nghe kỹ', instructionsEn: 'Listen carefully' };

  test('kỹ năng và phần thi', async () => {
    const type = await made('/admin/exam/types', { code: `EN${uid}`.slice(0, 20), name: 'Kỳ thi', scoreMin: 0, scoreMax: 10 });
    const skill = await roundTrip({ create: '/admin/exam/skills', detail: id => `/admin/exam/skills/${id}`, base: { examTypeId: type.id, code: 'NGHE', name: 'Nghe' }, fields: structure });
    await roundTrip({ create: '/admin/exam/sections', detail: id => `/admin/exam/sections/${id}`, base: { examSkillId: skill.id, code: 'PHAN1', name: 'Phần 1' }, fields: structure });
    const part = await made('/admin/exam/structures', { examTypeId: type.id, parentId: skill.id, nodeType: 'PART', code: 'P1', name: 'Part 1' });
    await made(`/admin/exam/sections/${part.id}`, { examSkillId: skill.id, code: 'P1', name: 'Part 1 mới' }, 'PATCH');
    const after = await ok('GET', `/admin/exam/sections/${part.id}`, undefined, admin);
    assert.deepEqual([after.name, after.nodeType], ['Part 1 mới', 'PART']);
  });

  test('các trường tiếng Anh', async () => {
    const descriptionEn = 'English description';
    await roundTrip({ create: '/admin/question/topics', detail: id => `/admin/question/topics/${id}`, base: { code: `EN${uid}`, name: 'Chủ đề' }, fields: { descriptionEn } });
    await roundTrip({ create: '/admin/assessment', detail: id => `/admin/assessment/${id}`, base: { examTypeId: exam.id, assessmentType: 'full_test', title: 'Đề', slug: `en-${uid}`, durationSeconds: 600 }, fields: { titleEn: 'Test', descriptionEn } });
    await roundTrip({ create: '/admin/gamification/achievements', detail: id => `/admin/gamification/achievements/${id}`, base: { code: `EN${uid}`, name: 'Huy hiệu', category: 'streak', conditionJson: { type: 'streak', value: 1 } }, fields: { nameEn: 'Badge', descriptionEn } });
    await roundTrip({ create: '/admin/question/groups', detail: id => `/admin/question/groups/${id}`, base: { title: 'Nhóm' }, fields: { instructions: 'Đọc đoạn văn', instructionsEn: 'Read the text' } });
    await roundTrip({ create: '/admin/question/questions', detail: id => `/admin/question/questions/${id}`, base: { examTypeId: exam.id, questionType: 'ESSAY', prompt: `Viết ${uid}` }, fields: { instructions: 'Viết 100 từ', instructionsEn: 'Write 100 words' } });
    await roundTrip({ create: '/admin/vocabulary/decks', detail: id => `/admin/vocabulary/decks/${id}`, base: { title: `Bộ ${uid}` }, fields: { descriptionEn } });
  });
});
