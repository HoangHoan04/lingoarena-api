import { MigrationInterface, QueryRunner } from 'typeorm';

export class ContentBatches1788490500000 implements MigrationInterface {
  name = 'ContentBatches1788490500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "content_batches" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(100) NOT NULL, "kind" character varying(20) NOT NULL, "title" character varying(255) NOT NULL, "source" character varying(255) NOT NULL, "license" character varying(100) NOT NULL, "checksum" character varying(64) NOT NULL, "totalRows" integer NOT NULL DEFAULT '0', "doneRows" integer NOT NULL DEFAULT '0', "skippedRows" integer NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL DEFAULT 'RUNNING', "error" text, "finishedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_d90539ecc8a47cd978562bd8e19" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_585c243d2cca75a8eacb44633f" ON "content_batches"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_content_batches_code" ON "content_batches"  ("code") `,
    );
    await queryRunner.query(`ALTER TABLE "grammar_topics" ADD "source" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "grammar_topics" ADD "license" character varying(100)`);
    await queryRunner.query(`ALTER TABLE "grammar_topics" ADD "batchCode" character varying(100)`);
    await queryRunner.query(`ALTER TABLE "learn_units" ADD "source" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "learn_units" ADD "license" character varying(100)`);
    await queryRunner.query(`ALTER TABLE "learn_units" ADD "batchCode" character varying(100)`);
    await queryRunner.query(`ALTER TABLE "graded_stories" ADD "source" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "graded_stories" ADD "license" character varying(100)`);
    await queryRunner.query(`ALTER TABLE "graded_stories" ADD "batchCode" character varying(100)`);
    await queryRunner.query(`ALTER TABLE "graded_stories" ADD "credit" text`);
    await queryRunner.query(`ALTER TABLE "graded_stories" ADD "sourceUrl" text`);
    await queryRunner.query(`ALTER TABLE "vocabularies" ADD "source" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "vocabularies" ADD "license" character varying(100)`);
    await queryRunner.query(`ALTER TABLE "vocabularies" ADD "batchCode" character varying(100)`);
    await queryRunner.query(`ALTER TABLE "vocabulary_decks" ADD "source" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "vocabulary_decks" ADD "license" character varying(100)`);
    await queryRunner.query(
      `ALTER TABLE "vocabulary_decks" ADD "batchCode" character varying(100)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_79b45dd164bab06428bc1631cc" ON "grammar_topics"  ("batchCode") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c5e6d873a06c4f91b272d593c1" ON "learn_units"  ("batchCode") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8485a640f2eb0254fc54c6cb3c" ON "graded_stories"  ("batchCode") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_33cc4329255d2b675718432af9" ON "vocabularies"  ("batchCode") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_039c046bfa792894e92cd2ed7e" ON "vocabulary_decks"  ("batchCode") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_039c046bfa792894e92cd2ed7e"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_33cc4329255d2b675718432af9"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8485a640f2eb0254fc54c6cb3c"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c5e6d873a06c4f91b272d593c1"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_79b45dd164bab06428bc1631cc"`);
    await queryRunner.query(`ALTER TABLE "vocabulary_decks" DROP COLUMN "batchCode"`);
    await queryRunner.query(`ALTER TABLE "vocabulary_decks" DROP COLUMN "license"`);
    await queryRunner.query(`ALTER TABLE "vocabulary_decks" DROP COLUMN "source"`);
    await queryRunner.query(`ALTER TABLE "vocabularies" DROP COLUMN "batchCode"`);
    await queryRunner.query(`ALTER TABLE "vocabularies" DROP COLUMN "license"`);
    await queryRunner.query(`ALTER TABLE "vocabularies" DROP COLUMN "source"`);
    await queryRunner.query(`ALTER TABLE "graded_stories" DROP COLUMN "sourceUrl"`);
    await queryRunner.query(`ALTER TABLE "graded_stories" DROP COLUMN "credit"`);
    await queryRunner.query(`ALTER TABLE "graded_stories" DROP COLUMN "batchCode"`);
    await queryRunner.query(`ALTER TABLE "graded_stories" DROP COLUMN "license"`);
    await queryRunner.query(`ALTER TABLE "graded_stories" DROP COLUMN "source"`);
    await queryRunner.query(`ALTER TABLE "learn_units" DROP COLUMN "batchCode"`);
    await queryRunner.query(`ALTER TABLE "learn_units" DROP COLUMN "license"`);
    await queryRunner.query(`ALTER TABLE "learn_units" DROP COLUMN "source"`);
    await queryRunner.query(`ALTER TABLE "grammar_topics" DROP COLUMN "batchCode"`);
    await queryRunner.query(`ALTER TABLE "grammar_topics" DROP COLUMN "license"`);
    await queryRunner.query(`ALTER TABLE "grammar_topics" DROP COLUMN "source"`);
    await queryRunner.query(`DROP INDEX "public"."uq_content_batches_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_585c243d2cca75a8eacb44633f"`);
    await queryRunner.query(`DROP TABLE "content_batches"`);
  }
}
