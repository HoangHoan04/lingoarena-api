import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdminFields1788489800000 implements MigrationInterface {
  name = 'AdminFields1788489800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "exam_structures" ADD "durationSeconds" integer`);
    await queryRunner.query(`ALTER TABLE "exam_structures" ADD "questionCount" integer`);
    await queryRunner.query(`ALTER TABLE "exam_structures" ADD "instructions" text`);
    await queryRunner.query(`ALTER TABLE "exam_structures" ADD "instructionsEn" text`);
    await queryRunner.query(`ALTER TABLE "rubrics" ADD "titleEn" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "rubrics" ADD "description" text`);
    await queryRunner.query(`ALTER TABLE "rubrics" ADD "descriptionEn" text`);
    await queryRunner.query(`ALTER TABLE "rubrics" ADD "examSkillId" uuid`);
    await queryRunner.query(`ALTER TABLE "assignment_submissions" ADD "aiSuggestionJson" jsonb`);
    await queryRunner.query(`ALTER TABLE "attempt_answers" ADD "audio" bytea`);
    await queryRunner.query(
      `ALTER TABLE "attempt_answers" ADD "audioMimeType" character varying(100)`,
    );
    await queryRunner.query(
      `ALTER TABLE "attempt_answers" ADD "hasAudio" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(`ALTER TABLE "courses" ADD "price" integer`);
    await queryRunner.query(`ALTER TABLE "courses" ADD "instructorName" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "achievements" ADD "icon" character varying(50)`);
    await queryRunner.query(`ALTER TABLE "achievements" ADD "color" character varying(20)`);
    await queryRunner.query(
      `ALTER TABLE "grammar_structures" ADD "reviewStatus" character varying(20) NOT NULL DEFAULT 'PENDING'`,
    );
    await queryRunner.query(
      `ALTER TABLE "grammar_structures" ADD "reviewedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(`ALTER TABLE "vocabularies" ADD "examTypeIds" jsonb`);
    await queryRunner.query(`ALTER TABLE "media_assets" ADD "source" text`);
    await queryRunner.query(`ALTER TABLE "media_assets" ADD "license" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "organizations" ADD "seatLimit" integer`);
    await queryRunner.query(
      `ALTER TABLE "support_tickets" ADD "status" character varying(30) NOT NULL DEFAULT 'OPEN'`,
    );
    await queryRunner.query(
      `UPDATE "support_tickets" SET status = CASE WHEN "closedAt" IS NOT NULL THEN 'CLOSED' WHEN "resolvedAt" IS NOT NULL THEN 'RESOLVED' ELSE 'OPEN' END`,
    );
    await queryRunner.query(`ALTER TABLE "taxonomies" ADD "examTypeId" uuid`);
    await queryRunner.query(`ALTER TABLE "vocabulary_deck_items" ADD "note" text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "vocabulary_deck_items" DROP COLUMN "note"`);
    await queryRunner.query(`ALTER TABLE "taxonomies" DROP COLUMN "examTypeId"`);
    await queryRunner.query(`ALTER TABLE "support_tickets" DROP COLUMN "status"`);
    await queryRunner.query(`ALTER TABLE "organizations" DROP COLUMN "seatLimit"`);
    await queryRunner.query(`ALTER TABLE "media_assets" DROP COLUMN "license"`);
    await queryRunner.query(`ALTER TABLE "media_assets" DROP COLUMN "source"`);
    await queryRunner.query(`ALTER TABLE "vocabularies" DROP COLUMN "examTypeIds"`);
    await queryRunner.query(`ALTER TABLE "grammar_structures" DROP COLUMN "reviewedAt"`);
    await queryRunner.query(`ALTER TABLE "grammar_structures" DROP COLUMN "reviewStatus"`);
    await queryRunner.query(`ALTER TABLE "achievements" DROP COLUMN "color"`);
    await queryRunner.query(`ALTER TABLE "achievements" DROP COLUMN "icon"`);
    await queryRunner.query(`ALTER TABLE "courses" DROP COLUMN "instructorName"`);
    await queryRunner.query(`ALTER TABLE "courses" DROP COLUMN "price"`);
    await queryRunner.query(`ALTER TABLE "attempt_answers" DROP COLUMN "hasAudio"`);
    await queryRunner.query(`ALTER TABLE "attempt_answers" DROP COLUMN "audioMimeType"`);
    await queryRunner.query(`ALTER TABLE "attempt_answers" DROP COLUMN "audio"`);
    await queryRunner.query(`ALTER TABLE "assignment_submissions" DROP COLUMN "aiSuggestionJson"`);
    await queryRunner.query(`ALTER TABLE "rubrics" DROP COLUMN "examSkillId"`);
    await queryRunner.query(`ALTER TABLE "rubrics" DROP COLUMN "descriptionEn"`);
    await queryRunner.query(`ALTER TABLE "rubrics" DROP COLUMN "description"`);
    await queryRunner.query(`ALTER TABLE "rubrics" DROP COLUMN "titleEn"`);
    await queryRunner.query(`ALTER TABLE "exam_structures" DROP COLUMN "instructionsEn"`);
    await queryRunner.query(`ALTER TABLE "exam_structures" DROP COLUMN "instructions"`);
    await queryRunner.query(`ALTER TABLE "exam_structures" DROP COLUMN "questionCount"`);
    await queryRunner.query(`ALTER TABLE "exam_structures" DROP COLUMN "durationSeconds"`);
  }
}
