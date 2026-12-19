import { compare, hash } from 'bcrypt';
import { MigrationInterface, QueryRunner } from 'typeorm';
import { PWD_SALT_ROUNDS } from '../common/constants';
import { LEGACY_DEFAULT_ADMIN_PASSWORD, resolveBootstrapAdmin } from '../database/bootstrap-admin';

/**
 * Database đã từng chạy bản migration cũ sẽ có tài khoản admin với mật khẩu mặc định công khai.
 * Migration này thay mật khẩu đó bằng ADMIN_BOOTSTRAP_PASSWORD và thu hồi mọi phiên đăng nhập của tài khoản.
 */
export class RotateLegacyAdminPassword1788489300000 implements MigrationInterface {
  name = 'RotateLegacyAdminPassword1788489300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const admins: { id: string; passwordHash: string | null }[] = await queryRunner.query(
      `SELECT id, "passwordHash" FROM users WHERE "isAdmin" = true AND "passwordHash" IS NOT NULL`,
    );

    const affected: string[] = [];
    for (const admin of admins) {
      if (
        admin.passwordHash &&
        (await compare(LEGACY_DEFAULT_ADMIN_PASSWORD, admin.passwordHash))
      ) {
        affected.push(admin.id);
      }
    }
    if (!affected.length) return;

    const { password } = resolveBootstrapAdmin();
    const passwordHash = await hash(password, PWD_SALT_ROUNDS);
    for (const id of affected) {
      await queryRunner.query(
        `UPDATE users SET "passwordHash" = $1, "updatedAt" = NOW() WHERE id = $2`,
        [passwordHash, id],
      );
      await queryRunner.query(`DELETE FROM user_sessions WHERE "userId" = $1`, [id]);
    }
  }

  public async down(): Promise<void> {
    // Không khôi phục mật khẩu mặc định.
  }
}
