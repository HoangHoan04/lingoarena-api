import { MigrationInterface, QueryRunner } from 'typeorm';

export class GameResultsLessonNotes1788490400000 implements MigrationInterface {
  name = 'GameResultsLessonNotes1788490400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "game_results" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "clientId" uuid NOT NULL, "gameId" character varying(50) NOT NULL, "score" integer NOT NULL, "correct" integer NOT NULL, "total" integer NOT NULL, "durationSeconds" integer NOT NULL, "xp" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_d45049161e874555e7cfe325afe" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e63bfae8ba1bbd2614be36731a" ON "game_results"  ("createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_game_results_best" ON "game_results"  ("userId", "gameId", "score")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_game_results_client" ON "game_results"  ("userId", "clientId")`,
    );
    await queryRunner.query(`ALTER TABLE "lesson_progress" ADD "notesJson" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "lesson_progress" DROP COLUMN "notesJson"`);
    await queryRunner.query(`DROP INDEX "public"."uq_game_results_client"`);
    await queryRunner.query(`DROP INDEX "public"."idx_game_results_best"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e63bfae8ba1bbd2614be36731a"`);
    await queryRunner.query(`DROP TABLE "game_results"`);
  }
}
