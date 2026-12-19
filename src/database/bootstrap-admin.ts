import { randomBytes } from 'crypto';

/**
 * Thông tin tài khoản quản trị đầu tiên.
 *
 * Mật khẩu KHÔNG được ghi cứng trong code (repo này public).
 * - Đặt ADMIN_BOOTSTRAP_PASSWORD (tối thiểu 12 ký tự) trước khi chạy migration.
 * - Nếu thiếu: production -> dừng migration; môi trường khác -> sinh mật khẩu ngẫu nhiên và in ra console một lần.
 */
export const LEGACY_DEFAULT_ADMIN_PASSWORD = 'admin123@';

export function resolveBootstrapAdmin() {
  const email = (process.env.ADMIN_BOOTSTRAP_EMAIL || 'admin@lingoarena.com').trim();
  const username = (process.env.ADMIN_BOOTSTRAP_USERNAME || 'admin').trim();
  let password = process.env.ADMIN_BOOTSTRAP_PASSWORD || '';
  let generated = false;

  if (!password) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Thiếu ADMIN_BOOTSTRAP_PASSWORD. Đặt biến này (>= 12 ký tự) rồi chạy lại migration.',
      );
    }
    password = randomBytes(12).toString('base64url');
    generated = true;
  }

  if (password.length < 12) {
    throw new Error('ADMIN_BOOTSTRAP_PASSWORD phải có ít nhất 12 ký tự.');
  }
  if (password === LEGACY_DEFAULT_ADMIN_PASSWORD) {
    throw new Error('Không được dùng lại mật khẩu mặc định cũ cho ADMIN_BOOTSTRAP_PASSWORD.');
  }

  if (generated) {
    console.warn(
      `\n[bootstrap-admin] Chưa đặt ADMIN_BOOTSTRAP_PASSWORD. Mật khẩu tạm cho ${email}: ${password}\n` +
        '[bootstrap-admin] Hãy đăng nhập và đổi mật khẩu ngay.\n',
    );
  }

  return { email, username, password };
}
