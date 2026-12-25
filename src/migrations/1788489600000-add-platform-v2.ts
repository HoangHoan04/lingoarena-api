import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPlatformV21788489600000 implements MigrationInterface {
  name = 'AddPlatformV21788489600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "ai_usage_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "feature" character varying(40) NOT NULL, "model" character varying(100), "promptVersion" integer, "userId" uuid, "promptTokens" integer NOT NULL DEFAULT '0', "completionTokens" integer NOT NULL DEFAULT '0', "latencyMs" integer NOT NULL DEFAULT '0', "cost" double precision, "isCached" boolean NOT NULL DEFAULT false, "isSuccess" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_7f42670987a1de5cb209a77e925" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_87f5cddbcd402ecfff2cc6bc2f" ON "ai_usage_logs"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_ai_usage_logs_created" ON "ai_usage_logs"  ("createdAt", "feature") `,
    );
    await queryRunner.query(
      `CREATE TABLE "ai_prompt_versions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "feature" character varying(40) NOT NULL, "versionNo" integer NOT NULL, "content" text NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'DRAFT', "rolloutPercent" integer NOT NULL DEFAULT '100', CONSTRAINT "PK_3df97ecf434bb3ad922dc3918f4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e9e1838652e498e181cb4abb0e" ON "ai_prompt_versions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_ai_prompt_versions_no" ON "ai_prompt_versions"  ("feature", "versionNo") `,
    );
    await queryRunner.query(
      `CREATE TABLE "ai_explanations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "cacheKey" character varying(64) NOT NULL, "exerciseId" uuid NOT NULL, "content" jsonb NOT NULL, CONSTRAINT "PK_0436aae6ef7f24b85b6df14f847" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ba70e6c422abf8c5ad84110c46" ON "ai_explanations"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_ai_explanations_exercise" ON "ai_explanations"  ("exerciseId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_ai_explanations_key" ON "ai_explanations"  ("cacheKey") `,
    );
    await queryRunner.query(
      `CREATE TABLE "pronunciation_attempts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "text" text NOT NULL, "lang" character varying(10) NOT NULL, "method" character varying(20) NOT NULL, "score" integer, "result" jsonb NOT NULL, "durationMs" integer, "audio" bytea, "hasAudio" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_4d54aa660e3d91f255566aa3f4a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_924bd829de040b2d63800530b2" ON "pronunciation_attempts"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_pronunciation_attempts_user" ON "pronunciation_attempts"  ("userId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "writing_submissions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "language" character varying(10) NOT NULL, "promptTitle" character varying(255) NOT NULL, "promptText" text NOT NULL, "examCode" character varying(20), "taskType" character varying(50), "assessmentId" uuid, "content" text NOT NULL, "wordCount" integer NOT NULL, "minWords" integer, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "result" jsonb, "disputeNote" text, CONSTRAINT "PK_9b25206ddee833d73f7bbafffc2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2ee99c7dbdbf87ccf83c045292" ON "writing_submissions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_writing_submissions_status" ON "writing_submissions"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_writing_submissions_user" ON "writing_submissions"  ("userId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "billing_plans" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(20) NOT NULL, "name" character varying(100) NOT NULL, "tagline" character varying(255), "priceMonth" integer, "priceYear" integer, "yearDiscountPercent" integer, "effectiveFrom" TIMESTAMP WITH TIME ZONE, "limits" jsonb NOT NULL, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_f5dd8c47fbdcd68a43b97f9795e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_67dcf9e66d724c6654470eb2aa" ON "billing_plans"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_billing_plans_code" ON "billing_plans"  ("code") `,
    );
    await queryRunner.query(
      `CREATE TABLE "billing_orders" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(20) NOT NULL, "userId" uuid NOT NULL, "planCode" character varying(20) NOT NULL, "months" integer NOT NULL, "amount" integer NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "reason" text, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "paidAt" TIMESTAMP WITH TIME ZONE, "validUntil" TIMESTAMP WITH TIME ZONE, "timeline" jsonb NOT NULL DEFAULT '[]', CONSTRAINT "PK_9fef1dd3428ed46f79b24f4ac2b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6f1b334d9215148947cfdc2f01" ON "billing_orders"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_billing_orders_status" ON "billing_orders"  ("status", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_billing_orders_user" ON "billing_orders"  ("userId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_billing_orders_code" ON "billing_orders"  ("code") `,
    );
    await queryRunner.query(
      `CREATE TABLE "bank_transactions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "externalId" character varying(100) NOT NULL, "amount" integer NOT NULL, "content" text NOT NULL, "transferredAt" TIMESTAMP WITH TIME ZONE NOT NULL, "orderId" uuid, "raw" jsonb NOT NULL, CONSTRAINT "PK_123cc87304eefb2c497b4acdd10" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_13eabe62181bb356d695b5de02" ON "bank_transactions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_bank_transactions_order" ON "bank_transactions"  ("orderId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_bank_transactions_external" ON "bank_transactions"  ("externalId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "entitlements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "planCode" character varying(20) NOT NULL, "startsAt" TIMESTAMP WITH TIME ZONE NOT NULL, "endsAt" TIMESTAMP WITH TIME ZONE NOT NULL, "source" character varying(20) NOT NULL, "orderId" uuid, "reason" text, CONSTRAINT "PK_6a45cb6f5747d49365a879bffde" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3b7afc887359cbf1e7a3d00c9e" ON "entitlements"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_entitlements_user" ON "entitlements"  ("userId", "endsAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "usage_counters" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "metric" character varying(30) NOT NULL, "periodKey" character varying(10) NOT NULL, "used" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_fb39db314fa8fc2b6653f2f4e31" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_62f247b55721c37008e65aec57" ON "usage_counters"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_usage_counters_period" ON "usage_counters"  ("userId", "metric", "periodKey") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_engagements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "gems" integer NOT NULL DEFAULT '0', "boostUntil" TIMESTAMP WITH TIME ZONE, "leagueTier" integer NOT NULL DEFAULT '1', "friendCode" character varying(12) NOT NULL, "owned" jsonb NOT NULL DEFAULT '{}', "equipped" jsonb NOT NULL DEFAULT '{}', "streakLost" jsonb, "lastMilestone" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_cea7195f9c4923468449348da46" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_24029735e6710602b14f54704a" ON "user_engagements"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_engagements_friend_code" ON "user_engagements"  ("friendCode") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_engagements_user" ON "user_engagements"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "wallet_transactions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "amount" integer NOT NULL, "balanceAfter" integer NOT NULL, "reason" character varying(30) NOT NULL, "refId" character varying(100), CONSTRAINT "PK_5120f131bde2cda940ec1a621db" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_024b4f997d0265a77d3b2f807b" ON "wallet_transactions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_wallet_transactions_ref" ON "wallet_transactions"  ("userId", "reason", "refId") WHERE "refId" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_wallet_transactions_user" ON "wallet_transactions"  ("userId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "league_groups" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "weekStart" date NOT NULL, "tier" integer NOT NULL, "groupNo" integer NOT NULL, "memberCount" integer NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL DEFAULT 'OPEN', CONSTRAINT "PK_703d7d37ba6cb291758ec1b5155" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1d22bf1912b10e50334eaa7fa2" ON "league_groups"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_league_groups_no" ON "league_groups"  ("weekStart", "tier", "groupNo") `,
    );
    await queryRunner.query(
      `CREATE TABLE "league_members" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "groupId" uuid NOT NULL, "userId" uuid NOT NULL, "weekStart" date NOT NULL, "tier" integer NOT NULL, "weeklyXp" integer NOT NULL DEFAULT '0', "reachedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "rank" integer, "result" character varying(10), "toTier" integer, "gems" integer NOT NULL DEFAULT '0', "seenAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_95e513e1dd8f7d519e03995cf29" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d7d81eef38cdad6dcca5dc7995" ON "league_members"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_league_members_group" ON "league_members"  ("groupId", "weeklyXp") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_league_members_week" ON "league_members"  ("userId", "weekStart") `,
    );
    await queryRunner.query(
      `CREATE TABLE "quests" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(50) NOT NULL, "title" character varying(255) NOT NULL, "titleEn" character varying(255), "description" text, "period" character varying(20) NOT NULL, "metric" character varying(30) NOT NULL, "targetCount" integer NOT NULL, "rewardGems" integer NOT NULL DEFAULT '0', "audience" character varying(20) NOT NULL DEFAULT 'ALL', "activeFrom" date, "activeTo" date, CONSTRAINT "PK_a037497017b64f530fe09c75364" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_03321b84f027db302917f63fe1" ON "quests"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_quests_code_alive" ON "quests"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_quests" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "questId" uuid NOT NULL, "periodKey" character varying(60) NOT NULL, "progress" integer NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL DEFAULT 'ACTIVE', "endsAt" TIMESTAMP WITH TIME ZONE NOT NULL, "pairId" uuid, "partnerUserId" uuid, "invitedByUserId" uuid, "inviteExpiresAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_26397091cd37dde7d59fde6084d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_86c83abd0f2f20cefe2ff74b74" ON "user_quests"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_user_quests_pair" ON "user_quests"  ("pairId") `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_quests_period" ON "user_quests"  ("userId", "questId", "periodKey") `,
    );
    await queryRunner.query(
      `CREATE TABLE "friendships" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "requesterId" uuid NOT NULL, "addresseeId" uuid NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'PENDING', CONSTRAINT "PK_08af97d0be72942681757f07bc8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_cec58c67558ff7859171b66984" ON "friendships"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_friendships_addressee" ON "friendships"  ("addresseeId", "status") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_friendships_pair" ON "friendships"  ("requesterId", "addresseeId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "friend_activities" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "type" character varying(30) NOT NULL, "data" jsonb NOT NULL, "cheeredBy" jsonb NOT NULL DEFAULT '[]', CONSTRAINT "PK_65d7b0b22aea4729570613263ac" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_4f5ed28686e434a3a1cd113517" ON "friend_activities"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_friend_activities_user" ON "friend_activities"  ("userId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "learn_courses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "slug" character varying(100) NOT NULL, "name" character varying(255) NOT NULL, "description" text, "fromLang" character varying(10) NOT NULL DEFAULT 'vi', "toLang" character varying(10) NOT NULL, "levelFramework" character varying(10) NOT NULL, "sortOrder" integer NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL DEFAULT 'DRAFT', CONSTRAINT "PK_dc0004647a72ddfe014881bae1d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8040be45bad44c5eba37fb3337" ON "learn_courses"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_learn_courses_slug_alive" ON "learn_courses"  ("slug") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "learn_sections" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "courseId" uuid NOT NULL, "name" character varying(255) NOT NULL, "description" text, "levelCode" character varying(20) NOT NULL, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_716095b574f2c962980ec7d5c4b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_32811965c8b474ccc3e5049d4a" ON "learn_sections"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learn_sections_course" ON "learn_sections"  ("courseId", "sortOrder") `,
    );
    await queryRunner.query(
      `CREATE TABLE "learn_units" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "courseId" uuid NOT NULL, "sectionId" uuid NOT NULL, "name" character varying(255) NOT NULL, "levelCode" character varying(20), "canDo" text, "grammarTip" jsonb, "itemIds" jsonb NOT NULL DEFAULT '[]', "sortOrder" integer NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL DEFAULT 'DRAFT', CONSTRAINT "PK_31bd2ea935deefdab7322fe0345" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_90ed63319e9fb1e1fbdc9a8e48" ON "learn_units"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learn_units_course" ON "learn_units"  ("courseId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learn_units_section" ON "learn_units"  ("sectionId", "sortOrder") `,
    );
    await queryRunner.query(
      `CREATE TABLE "learn_lessons" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "courseId" uuid NOT NULL, "unitId" uuid NOT NULL, "name" character varying(255) NOT NULL, "lessonType" character varying(20) NOT NULL DEFAULT 'NEW', "xpReward" integer NOT NULL DEFAULT '10', "sortOrder" integer NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL DEFAULT 'DRAFT', CONSTRAINT "PK_5c3cd93351f9dbd81e0d917bafa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ad90ccd158047f112155abc6af" ON "learn_lessons"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learn_lessons_course" ON "learn_lessons"  ("courseId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learn_lessons_unit" ON "learn_lessons"  ("unitId", "sortOrder") `,
    );
    await queryRunner.query(
      `CREATE TABLE "exercises" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "courseId" uuid NOT NULL, "lessonId" uuid NOT NULL, "type" character varying(5) NOT NULL, "payload" jsonb NOT NULL, "itemIds" jsonb NOT NULL DEFAULT '[]', "difficulty" integer NOT NULL DEFAULT '1', "hint" text, "explanationVi" text, "sortOrder" integer NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL DEFAULT 'DRAFT', "source" character varying(20) NOT NULL DEFAULT 'EDITOR', CONSTRAINT "PK_c4c46f5fa89a58ba7c2d894e3c3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_32d649f7120fc70ab239752597" ON "exercises"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_exercises_course" ON "exercises"  ("courseId") `);
    await queryRunner.query(
      `CREATE INDEX "idx_exercises_lesson" ON "exercises"  ("lessonId", "sortOrder") `,
    );
    await queryRunner.query(
      `CREATE TABLE "learn_course_versions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "courseId" uuid NOT NULL, "versionNo" integer NOT NULL, "snapshot" jsonb NOT NULL, "note" text, "changeCount" integer NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL, "rolloutPercent" integer NOT NULL DEFAULT '100', "publishedByName" character varying(255), "publishedAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_b9e24261b33ec14b480f6c80982" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8aabe574d38ff49a47005dc6ce" ON "learn_course_versions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learn_course_versions_status" ON "learn_course_versions"  ("courseId", "status") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_learn_course_versions_no" ON "learn_course_versions"  ("courseId", "versionNo") `,
    );
    await queryRunner.query(
      `CREATE TABLE "learning_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "language" character varying(10) NOT NULL, "kind" character varying(20) NOT NULL, "key" character varying(255) NOT NULL, "reading" character varying(255), "level" character varying(20), "meaningVi" text NOT NULL, "meaningEn" text, "data" jsonb NOT NULL DEFAULT '{}', "audioUrls" jsonb NOT NULL DEFAULT '[]', "source" character varying(255), "license" character varying(100), "searchText" text NOT NULL DEFAULT '', "legacyVocabularyId" uuid, "ownerUserId" uuid, CONSTRAINT "PK_7807d54eed8ef8d5f36ff38ddec" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_fa27324b61e99ca77e41142383" ON "learning_items"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learning_items_legacy" ON "learning_items"  ("legacyVocabularyId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learning_items_owner" ON "learning_items"  ("ownerUserId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_learning_items_key" ON "learning_items"  ("language", "kind", "key") WHERE "isDeleted" = false AND "ownerUserId" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "hanzi_characters" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "char" character varying(4) NOT NULL, "pinyin" character varying(50) NOT NULL, "meaningVi" text, "hanViet" character varying(100), "strokeCount" integer, "radical" character varying(10), "components" jsonb NOT NULL DEFAULT '[]', "confusables" jsonb NOT NULL DEFAULT '[]', "decomposition" character varying(50), "level" character varying(20), "source" character varying(255), CONSTRAINT "PK_9878ea45415b0713e92f832390e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_180f76b6774bee7f22a4991903" ON "hanzi_characters"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_hanzi_characters_char" ON "hanzi_characters"  ("char") `,
    );
    await queryRunner.query(
      `CREATE TABLE "graded_stories" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "language" character varying(10) NOT NULL, "level" character varying(20) NOT NULL, "title" character varying(255) NOT NULL, "titleVi" character varying(255), "icon" character varying(50), "minutes" integer NOT NULL DEFAULT '3', "pages" jsonb NOT NULL DEFAULT '[]', "questions" jsonb NOT NULL DEFAULT '[]', "itemIds" jsonb NOT NULL DEFAULT '[]', "status" character varying(20) NOT NULL DEFAULT 'DRAFT', "nativeApprovedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_f569b0309c77f9ac569a5cfe423" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_64fdc4747e029c069d0c945fd3" ON "graded_stories"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_graded_stories_lang" ON "graded_stories"  ("language", "level", "status") `,
    );
    await queryRunner.query(
      `CREATE TABLE "content_reviews" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "targetType" character varying(20) NOT NULL, "targetId" uuid NOT NULL, "courseId" uuid, "title" character varying(500) NOT NULL, "location" character varying(500), "exerciseType" character varying(5), "source" character varying(20) NOT NULL DEFAULT 'EDITOR', "status" character varying(20) NOT NULL DEFAULT 'PENDING', "submittedById" uuid, "submittedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "reviewedById" uuid, "reviewedAt" TIMESTAMP WITH TIME ZONE, "comments" jsonb NOT NULL DEFAULT '[]', CONSTRAINT "PK_5116678c7f41c2f4c4e02e2a128" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2f5594fc82919f1fad1eeba18d" ON "content_reviews"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_content_reviews_target" ON "content_reviews"  ("targetType", "targetId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_content_reviews_status" ON "content_reviews"  ("status", "submittedAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "content_audios" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "courseId" uuid NOT NULL, "text" text NOT NULL, "textHash" character varying(40) NOT NULL, "lang" character varying(10) NOT NULL, "voice" character varying(50) NOT NULL, "audioUrl" text, "status" character varying(20) NOT NULL DEFAULT 'MISSING', "note" text, CONSTRAINT "PK_7c762897234cc039873384088c2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_88d3616383cd8cd966addd05cd" ON "content_audios"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_content_audios_status" ON "content_audios"  ("status") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_content_audios_text" ON "content_audios"  ("courseId", "lang", "voice", "textHash") `,
    );
    await queryRunner.query(
      `CREATE TABLE "ai_draft_jobs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "unitId" uuid NOT NULL, "lessonId" uuid NOT NULL, "counts" jsonb NOT NULL, "note" text, "status" character varying(20) NOT NULL DEFAULT 'QUEUED', "error" text, "runAfter" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "items" jsonb NOT NULL DEFAULT '[]', CONSTRAINT "PK_747fcc551c77d9ffab67d155252" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d868a35287f6020dff46b32648" ON "ai_draft_jobs"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_ai_draft_jobs_status" ON "ai_draft_jobs"  ("status", "runAfter") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_courses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "courseId" uuid NOT NULL, "isActive" boolean NOT NULL DEFAULT false, "goal" character varying(20), "examCode" character varying(20), "placementLevel" character varying(20), "lastStudiedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_0802c48ad82a16822bd7041154a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6477fb5effbbe28e65f1038680" ON "user_courses"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_courses_link" ON "user_courses"  ("userId", "courseId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_lesson_progress" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "courseId" uuid NOT NULL, "lessonId" uuid NOT NULL, "bestAccuracy" integer NOT NULL DEFAULT '0', "timesCompleted" integer NOT NULL DEFAULT '0', "completedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_2d52c2d4b5f26e61b3169d3d01a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8830a408b85063e546c0311225" ON "user_lesson_progress"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_lesson_progress_course" ON "user_lesson_progress"  ("userId", "courseId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_lesson_progress_link" ON "user_lesson_progress"  ("userId", "lessonId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_unit_progress" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "courseId" uuid NOT NULL, "unitId" uuid NOT NULL, "completedAt" TIMESTAMP WITH TIME ZONE, "isSkipped" boolean NOT NULL DEFAULT false, "lastTest" jsonb, CONSTRAINT "PK_4d69721a99a9ae30b6fa73771da" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_25c14f120bf90cf4383a053a91" ON "user_unit_progress"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_unit_progress_course" ON "user_unit_progress"  ("userId", "courseId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_unit_progress_link" ON "user_unit_progress"  ("userId", "unitId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "learn_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "type" character varying(20) NOT NULL, "courseId" uuid, "unitId" uuid, "lessonId" uuid, "title" character varying(255) NOT NULL, "exercises" jsonb NOT NULL, "grades" jsonb NOT NULL DEFAULT '{}', "result" jsonb, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "completedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_485646881f4834284a1701e2ca5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_85ac5da20e291b1d53c4e4a425" ON "learn_sessions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learn_sessions_open" ON "learn_sessions"  ("userId", "lessonId") WHERE "completedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learn_sessions_user" ON "learn_sessions"  ("userId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "answer_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "sessionId" uuid NOT NULL, "exerciseId" uuid NOT NULL, "clientId" uuid NOT NULL, "exerciseType" character varying(5) NOT NULL, "itemIds" jsonb NOT NULL, "answer" jsonb NOT NULL, "answerText" text, "correct" boolean NOT NULL, "isSkipped" boolean NOT NULL DEFAULT false, "durationMs" integer NOT NULL DEFAULT '0', "hintUsed" boolean NOT NULL DEFAULT false, "attempt" integer NOT NULL DEFAULT '1', CONSTRAINT "PK_61816b7bb8ba52c8eed81f2be74" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_38cf3d174073b93e2b122fd372" ON "answer_events"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_answer_events_user" ON "answer_events"  ("userId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_answer_events_exercise" ON "answer_events"  ("exerciseId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_answer_events_client" ON "answer_events"  ("sessionId", "clientId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "content_reports" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "exerciseId" uuid NOT NULL, "sessionId" uuid, "reason" character varying(30) NOT NULL, "note" text, "answer" jsonb, "status" character varying(20) NOT NULL DEFAULT 'OPEN', CONSTRAINT "PK_6c59a68146cdde8de564ee649c1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_63e9f43b800105a7cab7ab238b" ON "content_reports"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_content_reports_status" ON "content_reports"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_content_reports_exercise" ON "content_reports"  ("exerciseId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "placement_attempts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "courseId" uuid NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'IN_PROGRESS', "state" jsonb NOT NULL, "result" jsonb, "finishedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_16ebb40f192c496f171b519686a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d10942fdde32b4ecc823f29d8a" ON "placement_attempts"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_placement_attempts_user" ON "placement_attempts"  ("userId", "courseId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_story_progress" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "storyId" uuid NOT NULL, "bestCorrect" integer NOT NULL DEFAULT '0', "timesCompleted" integer NOT NULL DEFAULT '0', "completedAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_94b178de9097ac1daedc7d63b0a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2721ecbd918f94e3cd2a08b33c" ON "user_story_progress"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_story_progress_link" ON "user_story_progress"  ("userId", "storyId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "memory_cards" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "itemId" uuid NOT NULL, "cardType" character varying(20) NOT NULL, "state" integer NOT NULL DEFAULT '0', "stability" double precision NOT NULL DEFAULT '0', "difficulty" double precision NOT NULL DEFAULT '0', "due" TIMESTAMP WITH TIME ZONE NOT NULL, "lastReviewedAt" TIMESTAMP WITH TIME ZONE, "reps" integer NOT NULL DEFAULT '0', "lapses" integer NOT NULL DEFAULT '0', "scheduledDays" integer NOT NULL DEFAULT '0', "learningSteps" integer NOT NULL DEFAULT '0', "wrongCount" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_d604c26376ac58308453c228da4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7cd4e87f5d0971f1a8093bd3a9" ON "memory_cards"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_memory_cards_due" ON "memory_cards"  ("userId", "due") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_memory_cards_link" ON "memory_cards"  ("userId", "itemId", "cardType") `,
    );
    await queryRunner.query(
      `CREATE TABLE "review_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "cardId" uuid NOT NULL, "itemId" uuid NOT NULL, "rating" character varying(10) NOT NULL, "correct" boolean NOT NULL, "stateBefore" integer NOT NULL, "stability" double precision NOT NULL, "difficulty" double precision NOT NULL, "durationMs" integer NOT NULL DEFAULT '0', "source" character varying(20) NOT NULL, "clientId" uuid, CONSTRAINT "PK_50f4c1ba68709ee9db5e55caace" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8922dfdee5b9a20b6c67131038" ON "review_logs"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_review_logs_client" ON "review_logs"  ("userId", "clientId") WHERE "clientId" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_review_logs_card" ON "review_logs"  ("cardId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_review_logs_user" ON "review_logs"  ("userId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "feature_flags" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "key" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "isEnabled" boolean NOT NULL DEFAULT false, "audience" character varying(20) NOT NULL DEFAULT 'ALL', "percent" integer NOT NULL DEFAULT '100', "allowEmails" jsonb NOT NULL DEFAULT '[]', "endsAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_db657d344e9caacfc9d5cf8bbac" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9a948896bab6a2c1d8e5ea18c1" ON "feature_flags"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_feature_flags_key" ON "feature_flags"  ("key") `,
    );
    await queryRunner.query(
      `CREATE TABLE "system_settings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "key" character varying(50) NOT NULL, "value" jsonb NOT NULL, CONSTRAINT "PK_82521f08790d248b2a80cc85d40" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5cdcdf866119116321e88f1ce4" ON "system_settings"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_system_settings_key" ON "system_settings"  ("key") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_settings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "data" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_00f004f5922a0744d174530d639" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f50d087c34c9556810e8955606" ON "user_settings"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_settings_user" ON "user_settings"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "product_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "name" character varying(50) NOT NULL, "anonId" character varying(64), "userId" uuid, "props" jsonb, CONSTRAINT "PK_9e89757662ab24d7fb05021713a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a89acd4b47084e37a08d547905" ON "product_events"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_product_events_name" ON "product_events"  ("name", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "push_subscriptions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "endpoint" text NOT NULL, "keys" jsonb, CONSTRAINT "PK_757fc8f00c34f66832668dc2e53" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_aa16f5853700312b35a59643ee" ON "push_subscriptions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_push_subscriptions_user" ON "push_subscriptions"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_push_subscriptions_endpoint" ON "push_subscriptions"  ("endpoint") `,
    );
    await queryRunner.query(
      `CREATE TABLE "classroom_announcements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "classroomId" uuid NOT NULL, "authorUserId" uuid NOT NULL, "title" character varying(255) NOT NULL, "content" text NOT NULL, CONSTRAINT "PK_53f92deac811925dfd83241700f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d6a085d8a9eca95e71c8039ce1" ON "classroom_announcements"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_classroom_announcements_class" ON "classroom_announcements"  ("classroomId", "createdAt") `,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "suspendedAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "users" ADD "suspendedReason" text`);
    await queryRunner.query(
      `ALTER TABLE "assignments" ADD "allowLate" boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(`ALTER TABLE "assignments" ADD "targetUserIds" jsonb`);
    await queryRunner.query(`ALTER TABLE "assignment_submissions" ADD "criteriaJson" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "user_daily_activities" ADD "isFrozen" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_error_items" ADD "correctDays" jsonb NOT NULL DEFAULT '[]'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user_error_items" DROP COLUMN "correctDays"`);
    await queryRunner.query(`ALTER TABLE "user_daily_activities" DROP COLUMN "isFrozen"`);
    await queryRunner.query(`ALTER TABLE "assignment_submissions" DROP COLUMN "criteriaJson"`);
    await queryRunner.query(`ALTER TABLE "assignments" DROP COLUMN "targetUserIds"`);
    await queryRunner.query(`ALTER TABLE "assignments" DROP COLUMN "allowLate"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "suspendedReason"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "suspendedAt"`);
    await queryRunner.query(`DROP INDEX "public"."idx_classroom_announcements_class"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d6a085d8a9eca95e71c8039ce1"`);
    await queryRunner.query(`DROP TABLE "classroom_announcements"`);
    await queryRunner.query(`DROP INDEX "public"."uq_push_subscriptions_endpoint"`);
    await queryRunner.query(`DROP INDEX "public"."idx_push_subscriptions_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_aa16f5853700312b35a59643ee"`);
    await queryRunner.query(`DROP TABLE "push_subscriptions"`);
    await queryRunner.query(`DROP INDEX "public"."idx_product_events_name"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a89acd4b47084e37a08d547905"`);
    await queryRunner.query(`DROP TABLE "product_events"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_settings_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f50d087c34c9556810e8955606"`);
    await queryRunner.query(`DROP TABLE "user_settings"`);
    await queryRunner.query(`DROP INDEX "public"."uq_system_settings_key"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5cdcdf866119116321e88f1ce4"`);
    await queryRunner.query(`DROP TABLE "system_settings"`);
    await queryRunner.query(`DROP INDEX "public"."uq_feature_flags_key"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9a948896bab6a2c1d8e5ea18c1"`);
    await queryRunner.query(`DROP TABLE "feature_flags"`);
    await queryRunner.query(`DROP INDEX "public"."idx_review_logs_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_review_logs_card"`);
    await queryRunner.query(`DROP INDEX "public"."uq_review_logs_client"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8922dfdee5b9a20b6c67131038"`);
    await queryRunner.query(`DROP TABLE "review_logs"`);
    await queryRunner.query(`DROP INDEX "public"."uq_memory_cards_link"`);
    await queryRunner.query(`DROP INDEX "public"."idx_memory_cards_due"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_7cd4e87f5d0971f1a8093bd3a9"`);
    await queryRunner.query(`DROP TABLE "memory_cards"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_story_progress_link"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2721ecbd918f94e3cd2a08b33c"`);
    await queryRunner.query(`DROP TABLE "user_story_progress"`);
    await queryRunner.query(`DROP INDEX "public"."idx_placement_attempts_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d10942fdde32b4ecc823f29d8a"`);
    await queryRunner.query(`DROP TABLE "placement_attempts"`);
    await queryRunner.query(`DROP INDEX "public"."idx_content_reports_exercise"`);
    await queryRunner.query(`DROP INDEX "public"."idx_content_reports_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_63e9f43b800105a7cab7ab238b"`);
    await queryRunner.query(`DROP TABLE "content_reports"`);
    await queryRunner.query(`DROP INDEX "public"."uq_answer_events_client"`);
    await queryRunner.query(`DROP INDEX "public"."idx_answer_events_exercise"`);
    await queryRunner.query(`DROP INDEX "public"."idx_answer_events_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_38cf3d174073b93e2b122fd372"`);
    await queryRunner.query(`DROP TABLE "answer_events"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learn_sessions_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learn_sessions_open"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_85ac5da20e291b1d53c4e4a425"`);
    await queryRunner.query(`DROP TABLE "learn_sessions"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_unit_progress_link"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_unit_progress_course"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_25c14f120bf90cf4383a053a91"`);
    await queryRunner.query(`DROP TABLE "user_unit_progress"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_lesson_progress_link"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_lesson_progress_course"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8830a408b85063e546c0311225"`);
    await queryRunner.query(`DROP TABLE "user_lesson_progress"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_courses_link"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6477fb5effbbe28e65f1038680"`);
    await queryRunner.query(`DROP TABLE "user_courses"`);
    await queryRunner.query(`DROP INDEX "public"."idx_ai_draft_jobs_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d868a35287f6020dff46b32648"`);
    await queryRunner.query(`DROP TABLE "ai_draft_jobs"`);
    await queryRunner.query(`DROP INDEX "public"."uq_content_audios_text"`);
    await queryRunner.query(`DROP INDEX "public"."idx_content_audios_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_88d3616383cd8cd966addd05cd"`);
    await queryRunner.query(`DROP TABLE "content_audios"`);
    await queryRunner.query(`DROP INDEX "public"."idx_content_reviews_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_content_reviews_target"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2f5594fc82919f1fad1eeba18d"`);
    await queryRunner.query(`DROP TABLE "content_reviews"`);
    await queryRunner.query(`DROP INDEX "public"."idx_graded_stories_lang"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_64fdc4747e029c069d0c945fd3"`);
    await queryRunner.query(`DROP TABLE "graded_stories"`);
    await queryRunner.query(`DROP INDEX "public"."uq_hanzi_characters_char"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_180f76b6774bee7f22a4991903"`);
    await queryRunner.query(`DROP TABLE "hanzi_characters"`);
    await queryRunner.query(`DROP INDEX "public"."uq_learning_items_key"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learning_items_owner"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learning_items_legacy"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_fa27324b61e99ca77e41142383"`);
    await queryRunner.query(`DROP TABLE "learning_items"`);
    await queryRunner.query(`DROP INDEX "public"."uq_learn_course_versions_no"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learn_course_versions_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8aabe574d38ff49a47005dc6ce"`);
    await queryRunner.query(`DROP TABLE "learn_course_versions"`);
    await queryRunner.query(`DROP INDEX "public"."idx_exercises_lesson"`);
    await queryRunner.query(`DROP INDEX "public"."idx_exercises_course"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_32d649f7120fc70ab239752597"`);
    await queryRunner.query(`DROP TABLE "exercises"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learn_lessons_unit"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learn_lessons_course"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ad90ccd158047f112155abc6af"`);
    await queryRunner.query(`DROP TABLE "learn_lessons"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learn_units_section"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learn_units_course"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_90ed63319e9fb1e1fbdc9a8e48"`);
    await queryRunner.query(`DROP TABLE "learn_units"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learn_sections_course"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_32811965c8b474ccc3e5049d4a"`);
    await queryRunner.query(`DROP TABLE "learn_sections"`);
    await queryRunner.query(`DROP INDEX "public"."uq_learn_courses_slug_alive"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8040be45bad44c5eba37fb3337"`);
    await queryRunner.query(`DROP TABLE "learn_courses"`);
    await queryRunner.query(`DROP INDEX "public"."idx_friend_activities_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_4f5ed28686e434a3a1cd113517"`);
    await queryRunner.query(`DROP TABLE "friend_activities"`);
    await queryRunner.query(`DROP INDEX "public"."uq_friendships_pair"`);
    await queryRunner.query(`DROP INDEX "public"."idx_friendships_addressee"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_cec58c67558ff7859171b66984"`);
    await queryRunner.query(`DROP TABLE "friendships"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_quests_period"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_quests_pair"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_86c83abd0f2f20cefe2ff74b74"`);
    await queryRunner.query(`DROP TABLE "user_quests"`);
    await queryRunner.query(`DROP INDEX "public"."uq_quests_code_alive"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_03321b84f027db302917f63fe1"`);
    await queryRunner.query(`DROP TABLE "quests"`);
    await queryRunner.query(`DROP INDEX "public"."uq_league_members_week"`);
    await queryRunner.query(`DROP INDEX "public"."idx_league_members_group"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d7d81eef38cdad6dcca5dc7995"`);
    await queryRunner.query(`DROP TABLE "league_members"`);
    await queryRunner.query(`DROP INDEX "public"."uq_league_groups_no"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_1d22bf1912b10e50334eaa7fa2"`);
    await queryRunner.query(`DROP TABLE "league_groups"`);
    await queryRunner.query(`DROP INDEX "public"."idx_wallet_transactions_user"`);
    await queryRunner.query(`DROP INDEX "public"."uq_wallet_transactions_ref"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_024b4f997d0265a77d3b2f807b"`);
    await queryRunner.query(`DROP TABLE "wallet_transactions"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_engagements_user"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_engagements_friend_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_24029735e6710602b14f54704a"`);
    await queryRunner.query(`DROP TABLE "user_engagements"`);
    await queryRunner.query(`DROP INDEX "public"."uq_usage_counters_period"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_62f247b55721c37008e65aec57"`);
    await queryRunner.query(`DROP TABLE "usage_counters"`);
    await queryRunner.query(`DROP INDEX "public"."idx_entitlements_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_3b7afc887359cbf1e7a3d00c9e"`);
    await queryRunner.query(`DROP TABLE "entitlements"`);
    await queryRunner.query(`DROP INDEX "public"."uq_bank_transactions_external"`);
    await queryRunner.query(`DROP INDEX "public"."idx_bank_transactions_order"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_13eabe62181bb356d695b5de02"`);
    await queryRunner.query(`DROP TABLE "bank_transactions"`);
    await queryRunner.query(`DROP INDEX "public"."uq_billing_orders_code"`);
    await queryRunner.query(`DROP INDEX "public"."idx_billing_orders_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_billing_orders_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6f1b334d9215148947cfdc2f01"`);
    await queryRunner.query(`DROP TABLE "billing_orders"`);
    await queryRunner.query(`DROP INDEX "public"."uq_billing_plans_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_67dcf9e66d724c6654470eb2aa"`);
    await queryRunner.query(`DROP TABLE "billing_plans"`);
    await queryRunner.query(`DROP INDEX "public"."idx_writing_submissions_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_writing_submissions_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2ee99c7dbdbf87ccf83c045292"`);
    await queryRunner.query(`DROP TABLE "writing_submissions"`);
    await queryRunner.query(`DROP INDEX "public"."idx_pronunciation_attempts_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_924bd829de040b2d63800530b2"`);
    await queryRunner.query(`DROP TABLE "pronunciation_attempts"`);
    await queryRunner.query(`DROP INDEX "public"."uq_ai_explanations_key"`);
    await queryRunner.query(`DROP INDEX "public"."idx_ai_explanations_exercise"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ba70e6c422abf8c5ad84110c46"`);
    await queryRunner.query(`DROP TABLE "ai_explanations"`);
    await queryRunner.query(`DROP INDEX "public"."uq_ai_prompt_versions_no"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e9e1838652e498e181cb4abb0e"`);
    await queryRunner.query(`DROP TABLE "ai_prompt_versions"`);
    await queryRunner.query(`DROP INDEX "public"."idx_ai_usage_logs_created"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_87f5cddbcd402ecfff2cc6bc2f"`);
    await queryRunner.query(`DROP TABLE "ai_usage_logs"`);
  }
}
