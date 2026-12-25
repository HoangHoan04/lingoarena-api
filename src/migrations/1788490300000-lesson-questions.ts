import { MigrationInterface, QueryRunner } from 'typeorm';

export class LessonQuestions1788490300000 implements MigrationInterface {
  name = 'LessonQuestions1788490300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "lesson_questions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "lessonId" uuid NOT NULL, "userId" uuid NOT NULL, "parentId" uuid, "content" text NOT NULL, CONSTRAINT "PK_lesson_questions" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_lesson_questions_lesson" ON "lesson_questions" ("lessonId", "parentId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_23877f60b3001ae80361f901ae" ON "lesson_questions" ("createdAt")`,
    );
    await queryRunner.query(
      `ALTER TABLE "classrooms" ADD "showRanking" boolean NOT NULL DEFAULT true`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "classrooms" DROP COLUMN "showRanking"`);
    await queryRunner.query(`DROP TABLE "lesson_questions"`);
  }
}
