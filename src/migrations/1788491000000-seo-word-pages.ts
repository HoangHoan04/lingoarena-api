import { MigrationInterface, QueryRunner } from 'typeorm';

export class SeoWordPages1788491000000 implements MigrationInterface {
  name = 'SeoWordPages1788491000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "seo_word_pages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "slug" character varying(120) NOT NULL, "normalizedWord" character varying(100) NOT NULL, CONSTRAINT "PK_seo_word_pages" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ffd702a48401aa7b13c6b27bb3" ON "seo_word_pages" ("createdAt")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_seo_word_pages_slug_alive" ON "seo_word_pages" ("slug") WHERE "isDeleted" = false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "seo_word_pages"`);
  }
}
