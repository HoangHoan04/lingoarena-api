import { MigrationInterface, QueryRunner } from 'typeorm';

export class ArenaRooms1788490200000 implements MigrationInterface {
  name = 'ArenaRooms1788490200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "arena_rooms" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(6) NOT NULL, "examStructureId" uuid NOT NULL, "hostUserId" uuid NOT NULL, "guestUserId" uuid, "matchId" uuid, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_arena_rooms" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_arena_rooms_code_alive" ON "arena_rooms" ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ab4f2c2fa771161f670ce55f75" ON "arena_rooms" ("createdAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "arena_rooms"`);
  }
}
