import { isChannelOn, notificationGroup } from './helpers';

describe('tùy chọn thông báo', () => {
  it('chưa đặt thì bật, tắt theo nhóm và theo kênh', () => {
    expect(isChannelOn(null, 'in_app', 'QUEST')).toBe(true);
    const prefs = { in_app: { classroom: false }, push: { grading_ready: false } };
    expect(isChannelOn(prefs, 'in_app', 'assignment_due')).toBe(false);
    expect(isChannelOn(prefs, 'push', 'assignment_due')).toBe(true);
    expect(isChannelOn(prefs, 'push', 'grading_ready')).toBe(false);
  });

  it('nhắc học và thông báo hệ thống không thuộc nhóm nào nên luôn gửi', () => {
    expect(notificationGroup('REMINDER')).toBeNull();
    expect(isChannelOn({ in_app: { REMINDER: false } }, 'in_app', 'REMINDER')).toBe(true);
  });
});
