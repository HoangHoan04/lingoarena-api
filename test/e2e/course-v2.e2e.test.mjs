/** Khóa học và lớp học phía người học: khóa nội dung, tiến độ, hỏi đáp, xếp hạng, nộp tệp. */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { adminToken, call, newUser, ok, refused, uid } from './helpers.mjs';

let admin;
let teacher;
let learner;
let friend;

async function done(method, path, body, token) {
  const res = await call(method, path, body, token);
  assert.ok([200, 201].includes(res.status), `${path}: ${res.status} ${JSON.stringify(res.json).slice(0, 500)}`);
  return res.json.data;
}

before(async () => {
  admin = await adminToken();
  teacher = await newUser('kh-giaovien');
  learner = await newUser('kh-hoc');
  friend = await newUser('kh-ban');
});

async function makeCourse(key, price) {
  const slug = `${key}-${uid}`;
  let course = await done('POST', '/admin/course', { code: slug, slug, title: `Khóa ${key}`, price, visibility: 'PUBLIC' }, admin);
  course = await done('POST', '/admin/course/sections', { courseId: course.id, title: 'Chương 1' }, admin);
  for (const [title, isPreview] of [['Xem thử', true], ['Bài khóa', false]]) {
    course = await done('POST', '/admin/course/lessons', { courseSectionId: course.sections[0].id, title, isPreview, sortOrder: isPreview ? 1 : 2 }, admin);
    const lesson = course.sections[0].lessons.find(item => item.title === title);
    await done('POST', '/admin/course/blocks', { lessonId: lesson.id, blockType: 'TEXT', contentJson: { text: `bi-mat-${title}` } }, admin);
  }
  await done('PUT', `/admin/course/publish/${course.id}`, {}, admin);
  const [preview, locked] = course.sections[0].lessons;
  return { id: course.id, slug, preview, locked };
}

describe('Khóa học', () => {
  let free;
  let paid;
  const bySlug = (course, token) => ok('GET', `/user/course/by-slug/${course.slug}`, undefined, token);

  before(async () => {
    free = await makeCourse('mien-phi', null);
    paid = await makeCourse('co-gia', 100000);
  });

  test('chưa ghi danh chỉ thấy mục lục và bài xem thử', async () => {
    for (const token of [undefined, learner.token]) {
      const course = await bySlug(free, token);
      const [preview, locked] = course.sections[0].lessons;
      assert.equal(preview.blocks[0].contentJson.text, 'bi-mat-Xem thử');
      assert.equal(locked.isLocked, true);
      assert.deepEqual(locked.blocks, []);
      assert.deepEqual(locked.blockTypes, ['TEXT']);
      assert.ok(!JSON.stringify(course).includes('bi-mat-Bài khóa'));
      assert.equal(course.lessonCount, 2);
      assert.equal(course.enrollment, null);
    }
    await refused(404, null, 'GET', `/user/course/lessons/${free.locked.id}`, undefined, learner.token);
  });

  test('khóa có giá không ghi danh miễn phí được, cả hai đường gọi', async () => {
    await refused(403, 'COURSE_NOT_PURCHASED', 'POST', `/user/course/enroll/${paid.id}`, {}, learner.token);
    await refused(403, 'COURSE_NOT_PURCHASED', 'POST', '/user/course/enroll', { courseId: paid.id }, learner.token);
    assert.equal((await bySlug(paid, learner.token)).enrollment, null);
  });

  test('quản trị mở và thu quyền học khóa có giá', async () => {
    const path = '/admin/billing/course-enrollments';
    const body = { courseId: paid.id, userId: learner.id };
    await refused(403, null, 'POST', path, { ...body, reason: 'x' }, learner.token);
    await refused(400, null, 'POST', path, body, admin);
    const { id } = await done('POST', path, { ...body, reason: 'Đã nhận chuyển khoản' }, admin);
    await refused(400, null, 'POST', path, { ...body, reason: 'x' }, admin);
    assert.equal((await bySlug(paid, learner.token)).sections[0].lessons[1].isLocked, false);
    const rows = await done('POST', `${path}/pagination`, { skip: 0, take: 10, where: { courseId: paid.id } }, admin);
    assert.deepEqual([rows[0].id, rows[0].user.id, rows[0].course.id], [id, learner.id, paid.id]);
    await done('POST', `${path}/${id}/revoke`, { reason: 'Hoàn tiền' }, admin);
    await refused(403, 'COURSE_NOT_PURCHASED', 'POST', `/user/course/enroll/${paid.id}`, {}, learner.token);
  });

  test('học viên của lớp gắn với khóa có giá thì ghi danh được', async () => {
    await done('POST', '/admin/classroom', { name: 'Lớp khóa', code: `KG${uid}`, teacherUserId: teacher.id, courseId: paid.id }, admin);
    await done('POST', '/user/classroom/join', { code: `KG${uid}` }, friend.token);
    await done('POST', `/user/course/enroll/${paid.id}`, {}, friend.token);
    const [, lesson] = (await bySlug(paid, friend.token)).sections[0].lessons;
    assert.equal(lesson.blocks[0].contentJson.text, 'bi-mat-Bài khóa');
  });

  test('tiến độ, bài học gần nhất, hoàn thành khóa', async () => {
    await done('POST', `/user/course/enroll/${free.id}`, {}, learner.token);
    const finish = lesson => done('POST', `/user/course/lessons/${lesson.id}/progress`, { progressPercent: 100 }, learner.token);
    const mine = async () => (await ok('GET', '/user/course/me/enrollments', undefined, learner.token)).find(row => row.courseId === free.id);
    let row = await mine();
    assert.deepEqual([row.lessonCount, row.completedLessons, row.lastLessonId], [2, 0, null]);
    await finish(free.preview);
    row = await mine();
    assert.deepEqual([row.completedLessons, row.progressPercent, row.lastLessonId], [1, 50, free.preview.id]);
    assert.notEqual(row.status, 'COMPLETED');
    await finish(free.locked);
    row = await mine();
    assert.deepEqual([row.completedLessons, row.lastLessonId, row.status], [2, free.locked.id, 'COMPLETED']);
    const course = await bySlug(free, learner.token);
    assert.equal(course.progress.length, 2);
    assert.equal(course.enrollment.progressPercent, 100);
    assert.equal(course.sections[0].lessons[1].isLocked, false);
  });

  test('ghi chú bài học lưu theo tài khoản, không đổi tiến độ', async () => {
    const path = `/user/course/lessons/${free.locked.id}/notes`;
    assert.deepEqual(await ok('GET', path, undefined, learner.token), []);
    const notes = [{ t: 12, text: 'Nhớ chỗ này', at: 1766700000000 }];
    assert.deepEqual(await ok('PUT', path, { notes }, learner.token), notes);
    assert.deepEqual(await ok('GET', path, undefined, learner.token), notes);
    await refused(400, null, 'PUT', path, { notes: [{ t: -1, text: 'x', at: 0 }] }, learner.token);
    await refused(404, null, 'GET', path, undefined, friend.token);
    const row = (await bySlug(free, learner.token)).progress.find(item => item.lessonId === free.locked.id);
    assert.equal(row.status, 'COMPLETED');
  });

  test('đánh giá có tên người viết, không có email', async () => {
    await done('POST', `/user/course/${free.id}/reviews`, { rating: 5, comment: 'Hay' }, learner.token);
    const [review] = (await bySlug(free)).reviews;
    assert.equal(review.person.userId, learner.id);
    assert.ok(!JSON.stringify(review).includes('@'));
  });

  test('hỏi đáp dưới bài học', async () => {
    const path = `/user/course/lessons/${free.locked.id}/questions`;
    await refused(404, null, 'GET', path, undefined, friend.token);
    await refused(400, null, 'POST', path, { content: '   ' }, learner.token);
    const [question] = await ok('POST', path, { content: 'Vì sao?' }, learner.token);
    assert.equal(question.person.userId, learner.id);
    await done('POST', `/user/course/enroll/${free.id}`, {}, friend.token);
    const [row] = await ok('POST', path, { content: 'Vì thế', parentId: question.id }, friend.token);
    assert.equal(row.replies[0].content, 'Vì thế');
    await refused(404, null, 'POST', path, { content: 'x', parentId: row.replies[0].id }, learner.token);
    await refused(404, null, 'DELETE', `/user/course/lesson-questions/${question.id}`, undefined, friend.token);
    await ok('DELETE', `/user/course/lesson-questions/${question.id}`, undefined, learner.token);
    assert.deepEqual(await ok('GET', path, undefined, learner.token), []);
  });
});

describe('Lớp học của tôi', () => {
  let classroom;
  let task;

  before(async () => {
    classroom = await done('POST', '/admin/classroom', { name: 'Lớp xếp hạng', code: `XH${uid}`, teacherUserId: teacher.id }, admin);
    for (const user of [learner, friend]) await done('POST', '/user/classroom/join', { code: `XH${uid}` }, user.token);
    task = await ok('POST', `/user/classroom/${classroom.id}/teach/assignments`, {
      title: 'Nộp tệp', assignmentType: 'writing', dueAt: new Date(Date.now() + 86400000).toISOString(), userIds: [learner.id],
    }, teacher.token);
  });

  test('danh sách lớp có giáo viên, sĩ số và bài đang mở của riêng mình', async () => {
    const mine = async user => (await ok('GET', '/user/classroom/me/classes', undefined, user.token)).memberships.find(row => row.classroomId === classroom.id).classroom;
    const own = await mine(learner);
    assert.equal(own.teacher.userId, teacher.id);
    assert.deepEqual([own.memberCount, own.openAssignments, own.onTimeRate], [2, 1, null]);
    assert.equal(new Date(own.nextDueAt).getTime(), new Date(task.dueAt).getTime());
    const other = await mine(friend);
    assert.deepEqual([other.openAssignments, other.nextDueAt], [0, null], 'bài không giao cho mình thì không tính');
    const { taught } = await ok('GET', '/user/classroom/me/classes', undefined, teacher.token);
    assert.equal(taught.find(row => row.id === classroom.id).openAssignments, 1);
  });

  test('thông báo bài tập mở đúng trang lớp', async () => {
    const rows = await done('POST', '/user/notification/me/pagination', { skip: 0, take: 20, where: { group: 'classroom', isUnread: true } }, learner.token);
    assert.ok(rows.some(row => row.actionUrl === `/classes/${classroom.id}` && row.group === 'classroom'));
  });

  test('xếp hạng trong lớp, giáo viên tắt được', async () => {
    const path = `/user/classroom/${classroom.id}/ranking`;
    const rows = await ok('GET', path, undefined, learner.token);
    assert.equal(rows.length, 2);
    assert.equal(rows.find(row => row.isMe).person.userId, learner.id);
    assert.ok(!JSON.stringify(rows).includes('@'));
    const settings = `/user/classroom/${classroom.id}/teach/settings`;
    await refused(404, null, 'PUT', settings, { showRanking: false }, learner.token);
    await ok('PUT', settings, { showRanking: false }, teacher.token);
    assert.equal(await ok('GET', path, undefined, learner.token), null);
    assert.equal((await ok('GET', path, undefined, teacher.token)).length, 2);
  });

  test('giáo viên khai lịch học, phòng trực tuyến, giáo trình', async () => {
    const settings = `/user/classroom/${classroom.id}/teach/settings`;
    const info = {
      meetingLink: 'https://meet.google.com/abc-defg-hij',
      schedule: 'Thứ Ba và thứ Năm, 19:30',
      syllabus: [{ week: 1, topic: 'Chào hỏi', status: 'current' }],
    };
    for (const bad of [{ meetingLink: 'http://a.com' }, { meetingLink: 'javascript:alert(1)' }, { syllabus: [{ week: 1, topic: 'x', status: 'la' }] }]) {
      await refused(400, null, 'PUT', settings, bad, teacher.token);
    }
    await ok('PUT', settings, info, teacher.token);
    const pick = ({ meetingLink, schedule, syllabus }) => ({ meetingLink, schedule, syllabus });
    assert.deepEqual(pick(await ok('GET', `/user/classroom/${classroom.id}`, undefined, learner.token)), info);
    const { memberships } = await ok('GET', '/user/classroom/me/classes', undefined, learner.token);
    assert.deepEqual(pick(memberships.find(row => row.classroomId === classroom.id).classroom), info);
    const { classroom: own } = await ok('GET', `/user/classroom/${classroom.id}/teach/overview`, undefined, teacher.token);
    assert.deepEqual(pick(own), info);
    assert.equal(own.showRanking, false, 'trường không gửi thì giữ nguyên');
    const cleared = await ok('PUT', settings, { meetingLink: null, schedule: null }, teacher.token);
    assert.deepEqual(pick(cleared), { meetingLink: null, schedule: null, syllabus: info.syllabus });
  });

  test('tệp nộp: chỉ người được giao tải lên, chỉ đính kèm tệp của mình', async () => {
    const files = `/user/classroom/assignments/${task.id}/files`;
    await refused(404, null, 'POST', files, {}, friend.token);
    await refused(400, null, 'POST', files, {}, learner.token);
    const form = new FormData();
    form.append('file', new Blob(['x'], { type: 'application/x-msdownload' }), 'a.exe');
    const bad = await fetch(`${process.env.E2E_API_URL || 'http://localhost:4300'}/api${files}`, { method: 'POST', headers: { authorization: `Bearer ${learner.token}` }, body: form });
    assert.equal(bad.status, 400, 'định dạng lạ bị từ chối');
    const asset = ownerId => done('POST', '/admin/media/assets', { ownerId, assetType: 'DOCUMENT', storageKey: `${ownerId}-${uid}`, publicUrl: 'https://example.com/a.pdf', originalFilename: 'a.pdf' }, admin);
    const submit = `/user/classroom/assignments/${task.id}/submit`;
    await refused(400, null, 'POST', submit, { mediaAssetIds: [(await asset(friend.id)).id] }, learner.token);
    const own = await asset(learner.id);
    await done('POST', submit, { mediaAssetIds: [own.id] }, learner.token);
    const [row] = await ok('GET', `/user/classroom/teach/assignments/${task.id}/submissions`, undefined, teacher.token);
    assert.ok(JSON.stringify(row).includes(own.id));
  });
});
