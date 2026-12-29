import { MigrationInterface, QueryRunner } from 'typeorm';

/** Đề thi và câu hỏi nạp theo lô cũng ghi nguồn, giấy phép và mã lô. */
export class ExamBatches1788491100000 implements MigrationInterface {
  name = 'ExamBatches1788491100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "questions" ADD "source" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "questions" ADD "license" character varying(100)`);
    await queryRunner.query(`ALTER TABLE "questions" ADD "batchCode" character varying(100)`);
    await queryRunner.query(`CREATE INDEX "idx_questions_batch" ON "questions" ("batchCode")`);
    await queryRunner.query(`ALTER TABLE "question_groups" ADD "source" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "question_groups" ADD "license" character varying(100)`);
    await queryRunner.query(`ALTER TABLE "question_groups" ADD "batchCode" character varying(100)`);
    await queryRunner.query(
      `CREATE INDEX "idx_question_groups_batch" ON "question_groups" ("batchCode")`,
    );
    await queryRunner.query(`ALTER TABLE "assessments" ADD "source" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "assessments" ADD "license" character varying(100)`);
    await queryRunner.query(`ALTER TABLE "assessments" ADD "batchCode" character varying(100)`);
    await queryRunner.query(`CREATE INDEX "idx_assessments_batch" ON "assessments" ("batchCode")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."idx_questions_batch"`);
    await queryRunner.query(`ALTER TABLE "questions" DROP COLUMN "batchCode"`);
    await queryRunner.query(`ALTER TABLE "questions" DROP COLUMN "license"`);
    await queryRunner.query(`ALTER TABLE "questions" DROP COLUMN "source"`);
    await queryRunner.query(`DROP INDEX "public"."idx_question_groups_batch"`);
    await queryRunner.query(`ALTER TABLE "question_groups" DROP COLUMN "batchCode"`);
    await queryRunner.query(`ALTER TABLE "question_groups" DROP COLUMN "license"`);
    await queryRunner.query(`ALTER TABLE "question_groups" DROP COLUMN "source"`);
    await queryRunner.query(`DROP INDEX "public"."idx_assessments_batch"`);
    await queryRunner.query(`ALTER TABLE "assessments" DROP COLUMN "batchCode"`);
    await queryRunner.query(`ALTER TABLE "assessments" DROP COLUMN "license"`);
    await queryRunner.query(`ALTER TABLE "assessments" DROP COLUMN "source"`);
  }
}
