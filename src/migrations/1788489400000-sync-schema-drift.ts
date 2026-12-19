import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Đồng bộ các chỗ lệch nhỏ giữa entity và schema để `migration:generate` trả về rỗng:
 * - rubrics.isActive: cột thừa (rubric dùng isDeleted để bật/tắt)
 * - roles.permissionCodes: default kiểu jsonb
 * - Tên FK assessments.examStructureId theo quy ước TypeORM
 */
export class SyncSchemaDrift1788489400000 implements MigrationInterface {
  name = 'SyncSchemaDrift1788489400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "rubrics" DROP COLUMN IF EXISTS "isActive"`);
    await queryRunner.query(
      `ALTER TABLE "roles" ALTER COLUMN "permissionCodes" SET DEFAULT '[]'::jsonb`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessments" DROP CONSTRAINT IF EXISTS "FK_assessments_exam_structure"`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessments" DROP CONSTRAINT IF EXISTS "FK_b0f3fd0e710fc8d6e6cee771fe4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessments" ADD CONSTRAINT "FK_b0f3fd0e710fc8d6e6cee771fe4" FOREIGN KEY ("examStructureId") REFERENCES "exam_structures"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "assessments" DROP CONSTRAINT IF EXISTS "FK_b0f3fd0e710fc8d6e6cee771fe4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessments" ADD CONSTRAINT "FK_assessments_exam_structure" FOREIGN KEY ("examStructureId") REFERENCES "exam_structures"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(`ALTER TABLE "roles" ALTER COLUMN "permissionCodes" SET DEFAULT '[]'`);
    await queryRunner.query(
      `ALTER TABLE "rubrics" ADD COLUMN IF NOT EXISTS "isActive" boolean NOT NULL DEFAULT true`,
    );
  }
}
