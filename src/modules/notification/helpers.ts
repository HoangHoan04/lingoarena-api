export const NOTIFICATION_CHANNELS = ['in_app', 'push', 'email'] as const;

/** Loại thông báo theo nhóm trong Cài đặt. Loại không có ở đây (nhắc học, hệ thống) luôn được gửi. */
export const NOTIFICATION_GROUPS: Record<string, string[]> = {
  grading: ['grading_ready', 'assignment_graded'],
  quests: ['QUEST'],
  classroom: ['assignment_due', 'CLASSROOM', 'CLASSROOM_REMIND', 'lesson_reply'],
  social: ['FRIEND', 'arena_challenge'],
  billing: ['billing_paid', 'billing_expiring', 'course_granted'],
};

export const notificationGroup = (type: string): string | null =>
  Object.keys(NOTIFICATION_GROUPS).find(group => NOTIFICATION_GROUPS[group].includes(type)) || null;

/** Chưa đặt thì mặc định bật. Bản 1.0 lưu theo loại thông báo nên vẫn đọc cả khóa đó. */
export function isChannelOn(prefs: any, channel: string, type: string): boolean {
  const group = notificationGroup(type);
  if (!group) return true;
  return prefs?.[channel]?.[group] !== false && prefs?.[channel]?.[type] !== false;
}
