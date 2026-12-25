type Level = 'view' | 'edit' | 'review' | 'publish';
type Area = { area: string; label: string; paths: string[]; levels: Level[] };

/** Các khu vực trong bảng phân quyền. Mã quyền là `<area>.<level>`, ví dụ `content.review`. */
const AREAS: Area[] = [
  {
    area: 'content',
    label: 'Khóa học và nội dung 2.0',
    paths: ['course-builder', 'content'],
    levels: ['view', 'edit', 'review', 'publish'],
  },
  {
    area: 'library',
    label: 'Thư viện 1.0 (từ vựng, ngữ pháp, khóa video)',
    paths: ['vocabulary', 'grammar', 'course', 'media', 'exam'],
    levels: ['view', 'edit'],
  },
  {
    area: 'assessment',
    label: 'Đề thi và chấm bài',
    paths: ['question', 'assessment'],
    levels: ['view', 'edit'],
  },
  {
    area: 'engagement',
    label: 'Giải đấu, nhiệm vụ, đấu trường',
    paths: ['leagues', 'quests', 'gamification', 'arena', 'leaderboard'],
    levels: ['view', 'edit'],
  },
  {
    area: 'community',
    label: 'Lớp học, tổ chức, hỗ trợ',
    paths: ['classroom', 'organization', 'support', 'notification', 'conversation'],
    levels: ['view', 'edit'],
  },
  { area: 'billing', label: 'Gói và đơn hàng', paths: ['billing'], levels: ['view', 'edit'] },
  { area: 'ai', label: 'AI', paths: ['ai'], levels: ['view', 'edit'] },
  { area: 'users', label: 'Người dùng', paths: ['users'], levels: ['view', 'edit'] },
  {
    area: 'system',
    label: 'Phân quyền và hệ thống',
    paths: ['roles', 'system', 'action-log'],
    levels: ['view', 'edit'],
  },
  {
    area: 'reports',
    label: 'Tổng quan và phân tích',
    paths: ['dashboard', 'analytics'],
    levels: ['view'],
  },
];

const PUBLISH = /\/(courses\/[^/]+\/publish|versions\/[^/]+\/(restore|rollout))$/;
const REVIEW = /\/(review\/[^/]+\/(approve|reject|native-approve)|audio\/[^/]+\/status)$/;
const READ_POST = /\/(pagination|select-box|export-excel)$/;
/** Đọc nhưng lộ dữ liệu cá nhân nên tính là quyền sửa. */
const SENSITIVE = /\/users\/[^/]+\/email$/;

export function permissionMatrix() {
  return AREAS.map(({ area, label, levels }) => {
    const code = (level: Level) => (levels.includes(level) ? `${area}.${level}` : null);
    return {
      area,
      label,
      view: code('view'),
      edit: code('edit'),
      review: code('review'),
      publish: code('publish'),
    };
  });
}

/** Quyền tối thiểu để gọi một endpoint quản trị; null khi endpoint không thuộc khu vực nào. */
export function requiredPermission(method: string, url: string): string | null {
  const path = url.split('?')[0].replace(/\/+$/, '');
  const area = AREAS.find(item =>
    item.paths.some(prefix => new RegExp(`/admin/${prefix}(/|$)`).test(path)),
  );
  if (!area) return null;
  let level: Level = 'edit';
  if (PUBLISH.test(path) && area.levels.includes('publish')) level = 'publish';
  else if (REVIEW.test(path) && area.levels.includes('review')) level = 'review';
  else if ((method === 'GET' && !SENSITIVE.test(path)) || READ_POST.test(path)) level = 'view';
  return `${area.area}.${level}`;
}

/** Có quyền sửa, duyệt hay xuất bản một khu vực thì cũng xem được khu vực đó. */
export function hasPermission(codes: string[], required: string | null): boolean {
  if (!required) return false;
  if (codes.includes(required)) return true;
  const [area, level] = required.split('.');
  return level === 'view' && codes.some(code => code.startsWith(`${area}.`));
}
