import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitData1788430118727 implements MigrationInterface {
  name = 'InitData1788430118727';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "action_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "actorCode" character varying(100), "actorName" character varying(255) NOT NULL, "actionType" character varying(50) NOT NULL, "entityType" character varying(100) NOT NULL, "entityId" uuid NOT NULL, "description" text NOT NULL, "dataBefore" jsonb, "dataAfter" jsonb, CONSTRAINT "PK_cc15d2a348eaf2e1e153055380c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_be0f0a3f3ea6c4baeb346085cd" ON "action_logs"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_10d92b765e7abe8548b8f57752" ON "action_logs"  ("entityId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_action_logs_entity" ON "action_logs"  ("entityType", "entityId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "arena_challenges" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "challengerUserId" uuid NOT NULL, "opponentUserId" uuid NOT NULL, "examStructureId" uuid NOT NULL, "message" text, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "arenaMatchId" uuid, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_f951c7993595fde2b3b7cd9379a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b23431ea598ed05388e0bd7895" ON "arena_challenges"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arena_challenges_challenger" ON "arena_challenges"  ("challengerUserId", "status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arena_challenges_opponent" ON "arena_challenges"  ("opponentUserId", "status") `,
    );
    await queryRunner.query(
      `CREATE TABLE "exam_types" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(20) NOT NULL, "name" character varying(100) NOT NULL, "nameEn" character varying(100), "description" text, "descriptionEn" text, "scoreMin" numeric(6,2) NOT NULL DEFAULT '0', "scoreMax" numeric(6,2) NOT NULL DEFAULT '100', "scoreStep" numeric(4,2) NOT NULL DEFAULT '1', "scoreSchema" jsonb, "hubContentJson" jsonb, "isActive" boolean NOT NULL DEFAULT true, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_aa2897f3176ef22cc87e38224cb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2bfbbc1fa85d3e1245c9d7e674" ON "exam_types"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_exam_types_is_active" ON "exam_types"  ("isActive") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_exam_types_code_alive" ON "exam_types"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "exam_structures" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "examTypeId" uuid NOT NULL, "parentId" uuid, "nodeType" character varying(20) NOT NULL, "code" character varying(50) NOT NULL, "name" character varying(150) NOT NULL, "nameEn" character varying(150), "partNumber" integer, "sortOrder" integer NOT NULL DEFAULT '0', "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_9c6f50e4bdae22ded0892f823e5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a338f0666207abcfd27a8c40ca" ON "exam_structures"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_exam_structures_node_type" ON "exam_structures"  ("nodeType") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_exam_structures_parent" ON "exam_structures"  ("parentId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_exam_structures_type_code_alive" ON "exam_structures"  ("examTypeId", "code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "arena_match_participants" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "arenaMatchId" uuid NOT NULL, "userId" uuid NOT NULL, "isBot" boolean NOT NULL DEFAULT false, "score" integer NOT NULL DEFAULT '0', "correctCount" integer NOT NULL DEFAULT '0', "totalAnswered" integer NOT NULL DEFAULT '0', "result" character varying(20), "eloBefore" integer NOT NULL DEFAULT '1000', "eloChange" integer NOT NULL DEFAULT '0', "joinedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1c51cf4f2b75bf2d5fc6ffdf632" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ed57909e892a9bee8e998b7ffb" ON "arena_match_participants"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arena_match_participants_user" ON "arena_match_participants"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_arena_match_participants_link" ON "arena_match_participants"  ("arenaMatchId", "userId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "arena_matches" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "examStructureId" uuid NOT NULL, "taxonomyId" uuid, "matchMode" character varying(20) NOT NULL, "maxPlayers" integer NOT NULL DEFAULT '2', "questionCount" integer NOT NULL DEFAULT '10', "durationSeconds" integer NOT NULL DEFAULT '300', "status" character varying(20) NOT NULL DEFAULT 'WAITING', "startedAt" TIMESTAMP WITH TIME ZONE, "finishedAt" TIMESTAMP WITH TIME ZONE, "matchConfigJson" jsonb, CONSTRAINT "PK_b53426f4c0150e9dd3de507689a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_fd49a3131837154e3f8fbcf9d8" ON "arena_matches"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arena_matches_structure" ON "arena_matches"  ("examStructureId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arena_matches_status" ON "arena_matches"  ("status") `,
    );
    await queryRunner.query(
      `CREATE TABLE "arena_match_questions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "arenaMatchId" uuid NOT NULL, "questionId" uuid NOT NULL, "questionVersionId" uuid NOT NULL, "questionSnapshotJson" jsonb NOT NULL, "sortOrder" integer NOT NULL DEFAULT '0', "timeLimitSeconds" integer NOT NULL DEFAULT '30', CONSTRAINT "PK_04f4dadf97d87f3dd5b77e330b6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e04fd3acd6e91aa1053bd27a5f" ON "arena_match_questions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arena_match_questions_match" ON "arena_match_questions"  ("arenaMatchId", "sortOrder") `,
    );
    await queryRunner.query(
      `CREATE TABLE "arena_match_answers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "arenaMatchQuestionId" uuid NOT NULL, "userId" uuid NOT NULL, "answerJson" jsonb NOT NULL, "isCorrect" boolean NOT NULL DEFAULT false, "timeTakenMs" integer NOT NULL DEFAULT '0', "pointsAwarded" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_7f089459f8d040dff9bd95014d6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1f58fe3964d48c83cb078f4e09" ON "arena_match_answers"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_arena_match_answers_link" ON "arena_match_answers"  ("arenaMatchQuestionId", "userId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "arena_queue_tickets" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "examStructureId" uuid NOT NULL, "matchMode" character varying(20) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'WAITING', "matchedMatchId" uuid, "enqueuedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_8e5023369fff04244866706e7c4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_44d30f0bb65ca18031374d1236" ON "arena_queue_tickets"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arena_queue_tickets_user" ON "arena_queue_tickets"  ("userId", "status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arena_queue_tickets_matching" ON "arena_queue_tickets"  ("examStructureId", "matchMode", "status") `,
    );
    await queryRunner.query(
      `CREATE TABLE "arena_ratings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "examStructureId" uuid NOT NULL, "eloRating" integer NOT NULL DEFAULT '1000', "peakElo" integer NOT NULL DEFAULT '1000', "matchesPlayed" integer NOT NULL DEFAULT '0', "wins" integer NOT NULL DEFAULT '0', "losses" integer NOT NULL DEFAULT '0', "draws" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_374513e7015406de13c1fe6ef32" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_959eb997b8f01ba326d693f22e" ON "arena_ratings"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arena_ratings_elo" ON "arena_ratings"  ("examStructureId", "eloRating") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_arena_ratings_user_structure" ON "arena_ratings"  ("userId", "examStructureId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "rubrics" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "examTypeId" uuid, "skillCode" character varying(50), "maxScore" numeric(6,2) NOT NULL DEFAULT '9', "criteriaJson" jsonb NOT NULL, "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_3dfcdc7f63f3fa048ebe0293a90" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ba7c709a66f7360180c4d1bcd9" ON "rubrics"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_rubrics_code_alive" ON "rubrics"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "answer_evaluations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "attemptAnswerId" uuid, "studySessionItemId" uuid, "rubricId" uuid, "graderType" character varying(20) NOT NULL, "graderUserId" uuid, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "overallScore" numeric(6,2), "scoreLabel" character varying(50), "criteriaScoresJson" jsonb, "errorsJson" jsonb, "vocabUpgradesJson" jsonb, "generalFeedback" text, "improvedText" text, "aiModel" character varying(100), "aiPromptTokens" integer, "aiCompletionTokens" integer, "aiRawResponseJson" jsonb, "evaluatedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_c5515cb44c2a12833fba69d52c5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3b6642243a0ea5347901b93f46" ON "answer_evaluations"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_answer_evaluations_status" ON "answer_evaluations"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_answer_evaluations_session_item" ON "answer_evaluations"  ("studySessionItemId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_answer_evaluations_attempt_answer" ON "answer_evaluations"  ("attemptAnswerId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "attempt_answers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "attemptQuestionId" uuid NOT NULL, "answerJson" jsonb NOT NULL, "isCorrect" boolean, "scoreAwarded" numeric(6,2), "gradingStatus" character varying(20) NOT NULL DEFAULT 'PENDING', "eventsJson" jsonb, "answeredAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_c950b8d432eadd8fff44a8548aa" UNIQUE ("attemptQuestionId"), CONSTRAINT "REL_c950b8d432eadd8fff44a8548a" UNIQUE ("attemptQuestionId"), CONSTRAINT "PK_b5f6f0c32809f5b14da916e6f06" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_14fc324c66d41133ae8ffc369a" ON "attempt_answers"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "attempt_questions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "attemptId" uuid NOT NULL, "assessmentSectionId" uuid, "questionId" uuid NOT NULL, "questionVersionId" uuid NOT NULL, "questionSnapshotJson" jsonb NOT NULL, "correctAnswerSnapshotJson" jsonb, "points" numeric(6,2) NOT NULL DEFAULT '1', "sortOrder" integer NOT NULL DEFAULT '0', "displayedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_677e7aa3ae10f63a31acadb8c88" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2d7465fef66cf6d001edd51eaa" ON "attempt_questions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_attempt_questions_attempt" ON "attempt_questions"  ("attemptId", "sortOrder") `,
    );
    await queryRunner.query(
      `CREATE TABLE "question_options" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "questionVersionId" uuid NOT NULL, "optionKey" character varying(10) NOT NULL, "content" text NOT NULL, "isCorrect" boolean NOT NULL DEFAULT false, "feedback" text, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_13be20e51c0738def32f00cf7d5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_4a84f4c6ff36a8f06e59a82f47" ON "question_options"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_question_options_version_key" ON "question_options"  ("questionVersionId", "optionKey") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "content_segments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "questionGroupId" uuid NOT NULL, "sortOrder" integer NOT NULL, "label" character varying(50), "text" text NOT NULL, "translationVi" text, "explanation" text, "startSec" numeric(8,2), "endSec" numeric(8,2), "keyVocabJson" jsonb, CONSTRAINT "PK_086749a82bd551ea1edf6e72c62" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6653b3b184f0fc3d649f7698c9" ON "content_segments"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_content_segments_group_order" ON "content_segments"  ("questionGroupId", "sortOrder") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "question_groups" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "examTypeId" uuid, "examStructureId" uuid, "stimulusType" character varying(30) NOT NULL, "title" character varying(255) NOT NULL, "titleEn" character varying(255), "instructions" text, "passageText" text, "summaryVi" text, "wordCount" integer, "recommendedTimeMin" integer, "cefrLevel" character varying(10), "coverImageUrl" text, "audioUrl" text, "youtubeId" character varying(50), "channelName" character varying(150), "channelAvatarUrl" text, "thumbnailUrl" text, "durationSec" integer, "keyVocabJson" jsonb, "status" character varying(20) NOT NULL DEFAULT 'DRAFT', CONSTRAINT "PK_ed2dbb62bbf024ce5d04504276f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ebaaf84b0ababb68e822619e57" ON "question_groups"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_question_groups_status" ON "question_groups"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_question_groups_exam_type" ON "question_groups"  ("examTypeId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_question_groups_stimulus_type" ON "question_groups"  ("stimulusType") `,
    );
    await queryRunner.query(
      `CREATE TABLE "questions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "questionGroupId" uuid, "examTypeId" uuid, "examStructureId" uuid, "questionType" character varying(30) NOT NULL, "questionNumber" integer, "difficultyLevel" integer NOT NULL DEFAULT '3', "cefrLevel" character varying(10), "defaultPoints" numeric(6,2) NOT NULL DEFAULT '1', "gradingStrategy" character varying(30) NOT NULL DEFAULT 'exact_match', "rubricId" uuid, "minWords" integer, "maxWords" integer, "timeLimitMin" integer, "currentVersionId" uuid, "status" character varying(20) NOT NULL DEFAULT 'DRAFT', "createdByUserId" uuid, CONSTRAINT "PK_08a6d4b0f49ff300bf3a0ca60ac" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d368912ef2183fa8196f642ee9" ON "questions"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_questions_status" ON "questions"  ("status") `);
    await queryRunner.query(
      `CREATE INDEX "idx_questions_group" ON "questions"  ("questionGroupId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_questions_exam_structure" ON "questions"  ("examStructureId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_questions_exam_type" ON "questions"  ("examTypeId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_questions_question_type" ON "questions"  ("questionType") `,
    );
    await queryRunner.query(
      `CREATE TABLE "question_versions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "questionId" uuid NOT NULL, "versionNumber" integer NOT NULL DEFAULT '1', "prompt" text NOT NULL, "instructions" text, "contentJson" jsonb, "correctAnswerJson" jsonb, "explanation" text, "explanationEn" text, "sampleAnswer" text, "sampleBand" character varying(20), "sampleAnalysisVi" text, "outlineIdeasJson" jsonb, "suggestedVocabJson" jsonb, "imageUrl" text, "metaJson" jsonb, "status" character varying(20) NOT NULL DEFAULT 'DRAFT', "createdByUserId" uuid, "reviewedByUserId" uuid, "publishedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_cf0e5fdf563f7d8286f7d8e68ea" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e3b0da1bcb12eba370c99c0447" ON "question_versions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_question_versions_status" ON "question_versions"  ("status") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_question_versions_number" ON "question_versions"  ("questionId", "versionNumber") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "assessment_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "assessmentSectionId" uuid NOT NULL, "questionId" uuid NOT NULL, "questionVersionId" uuid NOT NULL, "points" numeric(6,2) NOT NULL DEFAULT '1', "sortOrder" integer NOT NULL DEFAULT '0', "isRequired" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_57f59c2a3958b472d0c3e9519d6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a46e0ddbc070f47308aa7bd154" ON "assessment_items"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_assessment_items_section_question" ON "assessment_items"  ("assessmentSectionId", "questionId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "assessment_sections" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "assessmentId" uuid NOT NULL, "examStructureId" uuid NOT NULL, "title" character varying(255) NOT NULL, "instructions" text, "durationSeconds" integer, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_895e3f9b915f80bbce1325a5b8b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0b4c182ec1a6db3a6cef57b53d" ON "assessment_sections"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_assessment_sections_assessment" ON "assessment_sections"  ("assessmentId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "assessments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "examTypeId" uuid NOT NULL, "courseId" uuid, "assessmentType" character varying(30) NOT NULL, "slug" character varying(150) NOT NULL, "title" character varying(255) NOT NULL, "description" text, "durationSeconds" integer NOT NULL, "maxAttempts" integer, "passingScore" numeric(6,2), "selectionMode" character varying(20) NOT NULL DEFAULT 'FIXED', "showAnswersPolicy" character varying(30) NOT NULL DEFAULT 'AFTER_SUBMISSION', "isFree" boolean NOT NULL DEFAULT true, "status" character varying(20) NOT NULL DEFAULT 'DRAFT', "attemptCount" integer NOT NULL DEFAULT '0', "createdByUserId" uuid, CONSTRAINT "PK_a3442bd80a00e9111cefca57f6c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5b842a1a16b55c8fa677fd4510" ON "assessments"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_assessments_status" ON "assessments"  ("status") `);
    await queryRunner.query(
      `CREATE INDEX "idx_assessments_type" ON "assessments"  ("assessmentType") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_assessments_exam_type" ON "assessments"  ("examTypeId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_assessments_slug_alive" ON "assessments"  ("slug") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "assessment_attempts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "assessmentId" uuid NOT NULL, "userId" uuid NOT NULL, "attemptNumber" integer NOT NULL DEFAULT '1', "status" character varying(20) NOT NULL DEFAULT 'IN_PROGRESS', "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "submittedAt" TIMESTAMP WITH TIME ZONE, "objectiveScore" numeric(6,2), "subjectiveScore" numeric(6,2), "totalScore" numeric(6,2), "convertedScore" numeric(6,2), "gradingStatus" character varying(20) NOT NULL DEFAULT 'PENDING', "resultJson" jsonb, "lastHeartbeatAt" TIMESTAMP WITH TIME ZONE, "focusLossCount" integer NOT NULL DEFAULT '0', "clientMetadataJson" jsonb, CONSTRAINT "PK_3761b6653b00f7df0ca4c1049ce" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f56abb1670cd4de95ca8805521" ON "assessment_attempts"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_assessment_attempts_status" ON "assessment_attempts"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_assessment_attempts_user" ON "assessment_attempts"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_assessment_attempts_number" ON "assessment_attempts"  ("assessmentId", "userId", "attemptNumber") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_profiles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "fullName" character varying(255) NOT NULL, "displayName" character varying(100), "avatarUrl" text, "dateOfBirth" date, "gender" character varying(20), "countryCode" character varying(5) NOT NULL DEFAULT 'VN', "occupation" character varying(100), "schoolOrCompany" character varying(255), "bio" text, "currentLevel" character varying(10), "onboardingCompletedAt" TIMESTAMP WITH TIME ZONE, "notificationPrefsJson" jsonb, "preferencesJson" jsonb, CONSTRAINT "UQ_8481388d6325e752cd4d7e26c6d" UNIQUE ("userId"), CONSTRAINT "REL_8481388d6325e752cd4d7e26c6" UNIQUE ("userId"), CONSTRAINT "PK_1ec6662219f4605723f1e41b6cb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_08a7edf3f92da584c47ac94480" ON "user_profiles"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "roles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(50) NOT NULL, "name" character varying(100) NOT NULL, "nameEn" character varying(100), "description" text, "isSystem" boolean NOT NULL DEFAULT false, "permissionCodes" jsonb NOT NULL DEFAULT '[]'::jsonb, CONSTRAINT "UQ_f6d54f95c31b73fb1bdd8e91d0c" UNIQUE ("code"), CONSTRAINT "PK_c1433d71a4838793a49dcad46ab" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_4d018866397b1e7e78d03b4566" ON "roles"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_roles_code" ON "roles"  ("code") `);
    await queryRunner.query(
      `CREATE TABLE "user_roles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "roleId" uuid NOT NULL, "scopeType" character varying(20) NOT NULL DEFAULT 'GLOBAL', "scopeId" uuid, CONSTRAINT "PK_8acd5cf26ebd158416f477de799" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_03909444553db7eeb2fb420c43" ON "user_roles"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_user_roles_role_id" ON "user_roles"  ("roleId") `);
    await queryRunner.query(`CREATE INDEX "idx_user_roles_user_id" ON "user_roles"  ("userId") `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_user_roles_unique" ON "user_roles"  ("userId", "roleId", "scopeType", "scopeId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "tokenHash" character varying(255) NOT NULL, "familyId" uuid NOT NULL, "ipAddress" character varying(45), "userAgent" text, "deviceType" character varying(50), "deviceInfoJson" jsonb, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "isRevoked" boolean NOT NULL DEFAULT false, "lastActivityAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_4b2714b01e2aafe885e7ec75efb" UNIQUE ("tokenHash"), CONSTRAINT "PK_e93e031a5fed190d4789b6bfd83" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7cd9e4f815798aa97cadbef9ce" ON "user_sessions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_sessions_expires_at" ON "user_sessions"  ("expiresAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_sessions_token_hash" ON "user_sessions"  ("tokenHash") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_sessions_user_id" ON "user_sessions"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "verification_codes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid, "purpose" character varying(20) NOT NULL, "codeHash" character varying(255) NOT NULL, "channel" character varying(20) NOT NULL, "destination" character varying(255) NOT NULL, "attemptCount" integer NOT NULL DEFAULT '0', "maxAttempts" integer NOT NULL DEFAULT '5', "isUsed" boolean NOT NULL DEFAULT false, "usedAt" TIMESTAMP WITH TIME ZONE, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_18741b6b8bf1680dbf5057421d7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_582867db8ff0f4a6172a308496" ON "verification_codes"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_verification_codes_expires_at" ON "verification_codes"  ("expiresAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_verification_codes_user_purpose" ON "verification_codes"  ("userId", "purpose") `,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "email" character varying(255) NOT NULL, "phone" character varying(20), "username" character varying(50), "passwordHash" character varying(255), "isAdmin" boolean NOT NULL DEFAULT false, "emailVerifiedAt" TIMESTAMP WITH TIME ZONE, "phoneVerifiedAt" TIMESTAMP WITH TIME ZONE, "lastLoginAt" TIMESTAMP WITH TIME ZONE, "preferredLanguage" character varying(10) NOT NULL DEFAULT 'vi', "timezone" character varying(50) NOT NULL DEFAULT 'Asia/Ho_Chi_Minh', CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "UQ_a000cca60bcf04454e727699490" UNIQUE ("phone"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_204e9b624861ff4a5b26819210" ON "users"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_users_created_at" ON "users"  ("createdAt") `);
    await queryRunner.query(`CREATE INDEX "idx_users_is_deleted" ON "users"  ("isDeleted") `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_users_username_alive" ON "users"  ("username") WHERE "username" IS NOT NULL AND "isDeleted" = false`,
    );
    await queryRunner.query(`CREATE INDEX "idx_users_phone" ON "users"  ("phone") `);
    await queryRunner.query(`CREATE INDEX "idx_users_email" ON "users"  ("email") `);
    await queryRunner.query(
      `CREATE TABLE "oauth_accounts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "provider" character varying(50) NOT NULL, "providerUserId" character varying(255) NOT NULL, "profileJson" jsonb, CONSTRAINT "PK_710a81523f515b78f894e33bb10" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9e01928f54297d152f707a56f2" ON "oauth_accounts"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_oauth_accounts_provider_user" ON "oauth_accounts"  ("provider", "providerUserId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "classroom_members" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "classroomId" uuid NOT NULL, "userId" uuid NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'active', "joinedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "leftAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_a7c400db7ca8906d36fff4797d7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ab5faa453d6e30921e10ef7799" ON "classroom_members"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_classroom_members_user" ON "classroom_members"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_classroom_members_link" ON "classroom_members"  ("classroomId", "userId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "classrooms" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "teacherUserId" uuid NOT NULL, "courseId" uuid, "organizationId" uuid, "coverImageUrl" text, "description" text, "syllabusJson" jsonb, "meetingLink" text, "scheduleJson" jsonb, "startDate" date, "endDate" date, "capacity" integer, "status" character varying(20) NOT NULL DEFAULT 'DRAFT', CONSTRAINT "PK_20b7b82896c06eda27548bd0c24" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_042830a48f40805a6c1b4e1a6c" ON "classrooms"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_classrooms_status" ON "classrooms"  ("status") `);
    await queryRunner.query(
      `CREATE INDEX "idx_classrooms_teacher" ON "classrooms"  ("teacherUserId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_classrooms_code_alive" ON "classrooms"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "assignments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "classroomId" uuid NOT NULL, "title" character varying(255) NOT NULL, "description" text, "assignmentType" character varying(30) NOT NULL, "resourceId" uuid, "dueAt" TIMESTAMP WITH TIME ZONE, "maxScore" numeric(6,2), "createdByUserId" uuid NOT NULL, CONSTRAINT "PK_c54ca359535e0012b04dcbd80ee" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_cf914dae9013d93530d0bf0855" ON "assignments"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_assignments_due_at" ON "assignments"  ("dueAt") `);
    await queryRunner.query(
      `CREATE INDEX "idx_assignments_classroom" ON "assignments"  ("classroomId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "assignment_submissions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "assignmentId" uuid NOT NULL, "userId" uuid NOT NULL, "assessmentAttemptId" uuid, "status" character varying(20) NOT NULL DEFAULT 'submitted', "contentText" text, "score" numeric(6,2), "teacherFeedback" text, "submittedAt" TIMESTAMP WITH TIME ZONE, "gradedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_0caedc49d0357bedac05ca5a806" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0bf17f7bbe913dfb9e4cf80383" ON "assignment_submissions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_assignment_submissions_user" ON "assignment_submissions"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_assignment_submissions_link" ON "assignment_submissions"  ("assignmentId", "userId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "content_pages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "slug" character varying(150) NOT NULL, "title" character varying(255) NOT NULL, "titleEn" character varying(255), "excerpt" text, "bodyJson" jsonb NOT NULL, "coverImageUrl" text, "status" character varying(20) NOT NULL DEFAULT 'DRAFT', "publishedAt" TIMESTAMP WITH TIME ZONE, "seoJson" jsonb, CONSTRAINT "PK_5f7201667a2be0ed2f8f9a0876d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f7e129c46933cc702bae705c5c" ON "content_pages"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_content_pages_status" ON "content_pages"  ("status") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_content_pages_slug_alive" ON "content_pages"  ("slug") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "coupons" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(50) NOT NULL, "discountType" character varying(20) NOT NULL, "discountValue" bigint NOT NULL, "maxRedemptions" integer, "redemptionCount" integer NOT NULL DEFAULT '0', "startsAt" TIMESTAMP WITH TIME ZONE, "expiresAt" TIMESTAMP WITH TIME ZONE, "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_d7ea8864a0150183770f3e9a8cb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_26edbd6ee071c9b03442a6ae71" ON "coupons"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_coupons_code_alive" ON "coupons"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "payment_transactions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "orderId" uuid NOT NULL, "provider" character varying(30) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "amount" bigint NOT NULL, "externalRef" character varying(255), "qrCodeUrl" text, "providerPayloadJson" jsonb, "paidAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_d32b3c6b0d2c1d22604cbcc8c49" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3cbf41030b760b217db8dfae1e" ON "payment_transactions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_payment_transactions_status" ON "payment_transactions"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_payment_transactions_external_ref" ON "payment_transactions"  ("externalRef") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_payment_transactions_order" ON "payment_transactions"  ("orderId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "orders" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "orderNumber" character varying(50) NOT NULL, "userId" uuid NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "currency" character varying(3) NOT NULL DEFAULT 'VND', "subtotalAmount" bigint NOT NULL DEFAULT '0', "discountAmount" bigint NOT NULL DEFAULT '0', "totalAmount" bigint NOT NULL DEFAULT '0', "couponId" uuid, "referralCodeId" uuid, "placedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "paidAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_710e2d4957aa5878dfe94e4ac2f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1f4b9818a08b822a31493fdee9" ON "orders"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_orders_status" ON "orders"  ("status") `);
    await queryRunner.query(`CREATE INDEX "idx_orders_user" ON "orders"  ("userId") `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_orders_number_alive" ON "orders"  ("orderNumber") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "order_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "orderId" uuid NOT NULL, "productId" uuid NOT NULL, "productPriceId" uuid NOT NULL, "quantity" integer NOT NULL DEFAULT '1', "unitAmount" bigint NOT NULL, "productSnapshotJson" jsonb NOT NULL, CONSTRAINT "PK_005269d8574e6fac0493715c308" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9a05306052b5c834bf253bd63a" ON "order_items"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_order_items_order" ON "order_items"  ("orderId") `);
    await queryRunner.query(
      `CREATE TABLE "product_prices" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "productId" uuid NOT NULL, "currency" character varying(3) NOT NULL DEFAULT 'VND', "amount" bigint NOT NULL, "originalAmount" bigint, "billingPeriod" character varying(20), "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_31c33ddacf759f7c0e5d327c4bb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c05c9ca457fb4a982f08f3619d" ON "product_prices"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_product_prices_product" ON "product_prices"  ("productId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "products" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "productType" character varying(30) NOT NULL, "description" text, "thumbnailUrl" text, "isActive" boolean NOT NULL DEFAULT true, "isRecurring" boolean NOT NULL DEFAULT false, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_63fcb3d8806a6efd53dbc67430" ON "products"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_products_type" ON "products"  ("productType") `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_products_code_alive" ON "products"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "product_entitlements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "productId" uuid NOT NULL, "resourceType" character varying(30) NOT NULL, "resourceId" uuid, "accessLevel" character varying(20) NOT NULL DEFAULT 'standard', "usageLimit" integer, "durationDays" integer, CONSTRAINT "PK_9fb04a49c3772885151612541ae" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f3cbd8c11cdeb96893e17d864c" ON "product_entitlements"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_product_entitlements_product" ON "product_entitlements"  ("productId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "referral_codes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "code" character varying(50) NOT NULL, "rewardType" character varying(20) NOT NULL DEFAULT 'POINTS', "rewardValue" bigint NOT NULL DEFAULT '0', "usageCount" integer NOT NULL DEFAULT '0', "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_99f08e2ed9d39d8ce902f5f1f41" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d17ef0cf9bf31257937446799a" ON "referral_codes"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_referral_codes_code_alive" ON "referral_codes"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_referral_codes_user_alive" ON "referral_codes"  ("userId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_entitlements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "resourceType" character varying(30) NOT NULL, "resourceId" uuid, "accessLevel" character varying(20) NOT NULL DEFAULT 'standard', "sourceType" character varying(30) NOT NULL, "sourceId" uuid, "usageLimit" integer, "usageCount" integer NOT NULL DEFAULT '0', "startsAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "expiresAt" TIMESTAMP WITH TIME ZONE, "status" character varying(20) NOT NULL DEFAULT 'active', CONSTRAINT "PK_0a8de2d674e1cb797c9b46d575e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_80479db180b5931a20b9190e0d" ON "user_entitlements"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_entitlements_expires" ON "user_entitlements"  ("expiresAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_entitlements_lookup" ON "user_entitlements"  ("userId", "resourceType", "resourceId", "status") `,
    );
    await queryRunner.query(
      `CREATE TABLE "ai_tutor_personas" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(50) NOT NULL, "name" character varying(100) NOT NULL, "title" character varying(150) NOT NULL, "gender" character varying(20) NOT NULL, "accent" character varying(10) NOT NULL, "accentLabel" character varying(50) NOT NULL, "avatarUrl" text, "coverImageUrl" text, "roleDescription" text NOT NULL, "personality" text NOT NULL, "tagline" character varying(255), "topicsJson" jsonb, "speechRate" numeric(4,2) NOT NULL DEFAULT '1', "speechPitch" numeric(4,2) NOT NULL DEFAULT '1', "voiceLang" character varying(20) NOT NULL DEFAULT 'en-US', "animeId" character varying(50), "welcomeMessage" text NOT NULL, "welcomeMessageVi" text, "samplePromptsJson" jsonb, "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_a64ecf4a97eac5754468e113a92" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e17b7883b6d71926e1ea3d041e" ON "ai_tutor_personas"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_ai_tutor_personas_is_active" ON "ai_tutor_personas"  ("isActive") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_ai_tutor_personas_code_alive" ON "ai_tutor_personas"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "conversation_participants" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "conversationId" uuid NOT NULL, "userId" uuid NOT NULL, "role" character varying(20) NOT NULL DEFAULT 'MEMBER', "isMuted" boolean NOT NULL DEFAULT false, "isSpeaking" boolean NOT NULL DEFAULT false, "hasHandRaised" boolean NOT NULL DEFAULT false, "joinedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "leftAt" TIMESTAMP WITH TIME ZONE, "lastReadAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_61b51428ad9453f5921369fbe94" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_05f8507acf661d00d6e2678252" ON "conversation_participants"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversation_participants_user" ON "conversation_participants"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_conversation_participants_link" ON "conversation_participants"  ("conversationId", "userId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "conversations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "conversationType" character varying(30) NOT NULL, "title" character varying(255), "topic" character varying(255), "personaId" uuid, "hostUserId" uuid, "classroomId" uuid, "cefrLevel" character varying(20), "maxParticipants" integer, "isPrivate" boolean NOT NULL DEFAULT false, "passwordHash" character varying(255), "icebreakersJson" jsonb, "status" character varying(20) NOT NULL DEFAULT 'OPEN', "messageCount" integer NOT NULL DEFAULT '0', "lastMessageAt" TIMESTAMP WITH TIME ZONE, "metaJson" jsonb, CONSTRAINT "PK_ee34f4f7ced4ec8681f26bf04ef" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_682fd75da533261f7dac76da8a" ON "conversations"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversations_classroom" ON "conversations"  ("classroomId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversations_host" ON "conversations"  ("hostUserId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversations_type_status" ON "conversations"  ("conversationType", "status") `,
    );
    await queryRunner.query(
      `CREATE TABLE "conversation_messages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "conversationId" uuid NOT NULL, "senderUserId" uuid, "senderRole" character varying(20) NOT NULL, "content" text NOT NULL, "translationVi" text, "audioUrl" text, "audioDurationSeconds" numeric(6,2), "feedbackJson" jsonb, "isSystem" boolean NOT NULL DEFAULT false, "sentAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_113248f25c4c0a7c179b3f5a609" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7340aff0cd1dfc398e5b487bb5" ON "conversation_messages"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversation_messages_sender" ON "conversation_messages"  ("senderUserId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_conversation_messages_conversation" ON "conversation_messages"  ("conversationId", "sentAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "lesson_blocks" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "lessonId" uuid NOT NULL, "blockType" character varying(30) NOT NULL, "contentJson" jsonb NOT NULL, "questionGroupId" uuid, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_d005980e9101826f9a92fffa4ae" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a53bfb0dc4bdf5d3bb1c1b376e" ON "lesson_blocks"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_lesson_blocks_lesson" ON "lesson_blocks"  ("lessonId", "sortOrder") `,
    );
    await queryRunner.query(
      `CREATE TABLE "lessons" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "courseSectionId" uuid NOT NULL, "slug" character varying(150), "title" character varying(255) NOT NULL, "lessonType" character varying(20) NOT NULL, "estimatedMinutes" integer, "isPreview" boolean NOT NULL DEFAULT false, "sortOrder" integer NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL DEFAULT 'DRAFT', CONSTRAINT "PK_9b9a8d455cac672d262d7275730" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_20b631711e9640d7ff2c015110" ON "lessons"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_lessons_status" ON "lessons"  ("status") `);
    await queryRunner.query(
      `CREATE INDEX "idx_lessons_section" ON "lessons"  ("courseSectionId", "sortOrder") `,
    );
    await queryRunner.query(
      `CREATE TABLE "course_sections" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "courseId" uuid NOT NULL, "title" character varying(255) NOT NULL, "titleEn" character varying(255), "description" text, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_03086ef0602f2721612a5ce610d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_afed5e391bfc80247650a8129d" ON "course_sections"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_course_sections_course" ON "course_sections"  ("courseId", "sortOrder") `,
    );
    await queryRunner.query(
      `CREATE TABLE "courses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "examTypeId" uuid, "code" character varying(50) NOT NULL, "slug" character varying(150) NOT NULL, "title" character varying(255) NOT NULL, "titleEn" character varying(255), "shortDescription" text, "description" text, "thumbnailUrl" text, "levelFrom" character varying(10), "levelTo" character varying(10), "estimatedMinutes" integer, "instructorsJson" jsonb, "status" character varying(20) NOT NULL DEFAULT 'DRAFT', "visibility" character varying(20) NOT NULL DEFAULT 'PUBLIC', "publishedAt" TIMESTAMP WITH TIME ZONE, "enrollmentCount" integer NOT NULL DEFAULT '0', "ratingAvg" numeric(3,2), CONSTRAINT "PK_3f70a487cc718ad8eda4e6d58c9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_26990b4a9cf9ed64157a1c6296" ON "courses"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_courses_status" ON "courses"  ("status") `);
    await queryRunner.query(`CREATE INDEX "idx_courses_exam_type" ON "courses"  ("examTypeId") `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_courses_slug_alive" ON "courses"  ("slug") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_courses_code_alive" ON "courses"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "course_enrollments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "courseId" uuid NOT NULL, "sourceType" character varying(30), "status" character varying(20) NOT NULL DEFAULT 'NOT_STARTED', "progressPercent" numeric(5,2) NOT NULL DEFAULT '0', "enrolledAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "completedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_609f6e4f0fc9a6149a35211b380" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6fb65f3c084e7f721b4135f260" ON "course_enrollments"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_course_enrollments_user" ON "course_enrollments"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_course_enrollments_user_course" ON "course_enrollments"  ("userId", "courseId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "course_reviews" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "courseId" uuid NOT NULL, "userId" uuid NOT NULL, "rating" integer NOT NULL, "comment" text, "targetBand" character varying(20), "helpfulCount" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_2dc117d5b688a2040125a09d1f1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8fb95aea141fbcbf3a9bc6d99a" ON "course_reviews"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_course_reviews_course" ON "course_reviews"  ("courseId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_course_reviews_course_user" ON "course_reviews"  ("courseId", "userId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "lesson_progress" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "lessonId" uuid NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'NOT_STARTED', "progressPercent" numeric(5,2) NOT NULL DEFAULT '0', "lastPositionJson" jsonb, "completedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_e6223ebbc5f8f5fce40e0193de1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a337c050318d15487544b39858" ON "lesson_progress"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_lesson_progress_user" ON "lesson_progress"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_lesson_progress_user_lesson" ON "lesson_progress"  ("userId", "lessonId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "daily_challenges" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(50) NOT NULL, "title" character varying(255) NOT NULL, "challengeType" character varying(30) NOT NULL, "targetCount" integer NOT NULL DEFAULT '1', "rewardPoints" integer NOT NULL DEFAULT '0', "activeDate" date NOT NULL, "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_bdffde6b0cd1b5933043dc38ae1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_32df9079fc9827a7ad0be9772f" ON "daily_challenges"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_daily_challenges_active_date" ON "daily_challenges"  ("activeDate", "isActive") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_daily_challenges_code_date" ON "daily_challenges"  ("code", "activeDate") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "leaderboard_snapshots" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "boardType" character varying(30) NOT NULL, "period" character varying(20) NOT NULL, "periodKey" character varying(20) NOT NULL, "userId" uuid NOT NULL, "rank" integer NOT NULL, "score" numeric(12,2) NOT NULL, "metadataJson" jsonb, "snapshottedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_da13dd4f20492c08690d403dfa6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2961a8c6535fd44c6de8eef88e" ON "leaderboard_snapshots"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_leaderboard_snapshots_board" ON "leaderboard_snapshots"  ("boardType", "period", "periodKey", "rank") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_leaderboard_snapshots_entry" ON "leaderboard_snapshots"  ("boardType", "period", "periodKey", "userId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "achievements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(50) NOT NULL, "title" character varying(255) NOT NULL, "description" text, "category" character varying(30) NOT NULL, "iconUrl" text, "criteriaJson" jsonb NOT NULL, "rewardPoints" integer NOT NULL DEFAULT '0', "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_1bc19c37c6249f70186f318d71d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e09426a3f8d0409d2e6e0a7b37" ON "achievements"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_achievements_category" ON "achievements"  ("category") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_achievements_code_alive" ON "achievements"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "point_ledger_entries" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "reason" character varying(30) NOT NULL, "points" integer NOT NULL, "sourceType" character varying(30), "sourceId" uuid, "earnedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_fcbbb204d0ef92e36abb0dfe8c0" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_4d3945bb65a0e985b282a55a59" ON "point_ledger_entries"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_point_ledger_entries_reason" ON "point_ledger_entries"  ("userId", "reason") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_point_ledger_entries_user" ON "point_ledger_entries"  ("userId", "earnedAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_achievements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "achievementId" uuid NOT NULL, "earnedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "progressJson" jsonb, CONSTRAINT "PK_3d94aba7e9ed55365f68b5e77fa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b5907b3b658eb6d4247e10113b" ON "user_achievements"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_achievements_user" ON "user_achievements"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_achievements_link" ON "user_achievements"  ("userId", "achievementId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_daily_challenge_progress" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "dailyChallengeId" uuid NOT NULL, "progressCount" integer NOT NULL DEFAULT '0', "completedAt" TIMESTAMP WITH TIME ZONE, "pointsAwarded" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_45b0ae9c9d86199950445954b8c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_97a25546def5c09108f7424e1c" ON "user_daily_challenge_progress"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_daily_challenge_progress_link" ON "user_daily_challenge_progress"  ("userId", "dailyChallengeId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_gamification_stats" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "totalPoints" integer NOT NULL DEFAULT '0', "currentLevel" integer NOT NULL DEFAULT '1', "currentStreakDays" integer NOT NULL DEFAULT '0', "longestStreakDays" integer NOT NULL DEFAULT '0', "lastActivityDate" date, "freezeCredits" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_d5397fae33e83601836cd4f4a3b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e0d3f3253344b509e218b232d5" ON "user_gamification_stats"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_gamification_stats_points" ON "user_gamification_stats"  ("totalPoints") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_gamification_stats_user" ON "user_gamification_stats"  ("userId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "grammar_topics" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "parentId" uuid, "slug" character varying(150) NOT NULL, "title" character varying(255) NOT NULL, "titleEn" character varying(255), "description" text, "cefrLevel" character varying(10), "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_ecaf2e5fdb7b1ba5d216d030d83" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8990eade202ce0f8626edd12e0" ON "grammar_topics"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_grammar_topics_parent" ON "grammar_topics"  ("parentId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_grammar_topics_slug_alive" ON "grammar_topics"  ("slug") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "grammar_structures" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "grammarTopicId" uuid NOT NULL, "title" character varying(255) NOT NULL, "titleEn" character varying(255), "formula" text NOT NULL, "meaningVi" text NOT NULL, "meaningEn" text, "usageContent" text, "commonMistakes" text, "examplesJson" jsonb, "sortOrder" integer NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL DEFAULT 'DRAFT', CONSTRAINT "PK_45dc12be340bafa856fc5b1e894" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9e4a3d19863453724c2ff20931" ON "grammar_structures"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_grammar_structures_status" ON "grammar_structures"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_grammar_structures_topic" ON "grammar_structures"  ("grammarTopicId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_learning_goals" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "examTypeId" uuid NOT NULL, "currentScore" numeric(6,2), "targetScore" numeric(6,2) NOT NULL, "examDate" date, "minutesPerDay" integer NOT NULL DEFAULT '30', "daysPerWeek" integer NOT NULL DEFAULT '5', "isCurrent" boolean NOT NULL DEFAULT true, "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "completedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_25586b28bbcbbe09729df68313e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_83a0c5a46d259ae59d62fb3a6b" ON "user_learning_goals"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_learning_goals_current" ON "user_learning_goals"  ("userId", "isCurrent") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_learning_goals_user" ON "user_learning_goals"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "learning_paths" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "goalId" uuid NOT NULL, "pathVersion" integer NOT NULL DEFAULT '1', "status" character varying(20) NOT NULL DEFAULT 'active', "generatedBy" character varying(20) NOT NULL DEFAULT 'rule_engine', "generatedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_2f073530d2af4a865296c06274c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8e87ba6047d885048233e6eb5b" ON "learning_paths"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learning_paths_status" ON "learning_paths"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learning_paths_user" ON "learning_paths"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "learning_path_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "learningPathId" uuid NOT NULL, "itemType" character varying(30) NOT NULL, "itemId" uuid NOT NULL, "scheduledDate" date NOT NULL, "sortOrder" integer NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL DEFAULT 'NOT_STARTED', "reasonJson" jsonb, "completedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_acf0d8464de45c76b8f6e4bb80e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_87fc66a870a8e007b87a4a6c60" ON "learning_path_items"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learning_path_items_scheduled" ON "learning_path_items"  ("learningPathId", "scheduledDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_learning_path_items_path" ON "learning_path_items"  ("learningPathId", "sortOrder") `,
    );
    await queryRunner.query(
      `CREATE TABLE "study_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "sessionType" character varying(30) NOT NULL, "deckId" uuid, "questionGroupId" uuid, "status" character varying(20) NOT NULL DEFAULT 'IN_PROGRESS', "studyMode" character varying(20), "totalItems" integer NOT NULL DEFAULT '0', "completedItems" integer NOT NULL DEFAULT '0', "correctItems" integer NOT NULL DEFAULT '0', "score" numeric(6,2), "durationSeconds" integer NOT NULL DEFAULT '0', "wordsPerMinute" integer, "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "endedAt" TIMESTAMP WITH TIME ZONE, "configJson" jsonb, CONSTRAINT "PK_529b2be328c0a953f9bf0cf988e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0ad7f6fef19fdaa84006bb327b" ON "study_sessions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_study_sessions_started" ON "study_sessions"  ("userId", "startedAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_study_sessions_user_type" ON "study_sessions"  ("userId", "sessionType") `,
    );
    await queryRunner.query(
      `CREATE TABLE "study_session_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "studySessionId" uuid NOT NULL, "targetType" character varying(30) NOT NULL, "targetId" uuid NOT NULL, "sortOrder" integer NOT NULL DEFAULT '0', "answerJson" jsonb, "isCorrect" boolean, "rating" character varying(20), "responseTimeMs" integer, CONSTRAINT "PK_1711197370a7c7a21569e660b5d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f9416a11ebead48949907d41b5" ON "study_session_items"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_study_session_items_session" ON "study_session_items"  ("studySessionId", "sortOrder") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_daily_activities" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "activityDate" date NOT NULL, "studyMinutes" integer NOT NULL DEFAULT '0', "vocabReviewed" integer NOT NULL DEFAULT '0', "lessonsCompleted" integer NOT NULL DEFAULT '0', "questionsAnswered" integer NOT NULL DEFAULT '0', "arenaMatches" integer NOT NULL DEFAULT '0', "pointsEarned" integer NOT NULL DEFAULT '0', "streakCount" integer NOT NULL DEFAULT '0', "goalMet" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_a9fa19bcb6d06e95718eebaf9c9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b0f02238fde931f9b31a8717a8" ON "user_daily_activities"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_daily_activities_user_date" ON "user_daily_activities"  ("userId", "activityDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_daily_activities_date" ON "user_daily_activities"  ("userId", "activityDate") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_error_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "errorType" character varying(30) NOT NULL, "sourceType" character varying(30), "sourceId" uuid, "questionId" uuid, "grammarStructureId" uuid, "vocabularyId" uuid, "description" text NOT NULL, "wrongText" text, "correctedText" text, "occurrenceCount" integer NOT NULL DEFAULT '1', "isResolved" boolean NOT NULL DEFAULT false, "lastOccurredAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "resolvedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_e0bb1b24fa65d9ca60abbe3850b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_853ef4034394c4c67d7a05e274" ON "user_error_items"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_error_items_error_type" ON "user_error_items"  ("userId", "errorType") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_error_items_unresolved" ON "user_error_items"  ("userId", "isResolved") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_error_items_user" ON "user_error_items"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_mastery" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "targetType" character varying(20) NOT NULL, "targetId" uuid NOT NULL, "masteryScore" numeric(5,2) NOT NULL DEFAULT '0', "practiceCount" integer NOT NULL DEFAULT '0', "correctCount" integer NOT NULL DEFAULT '0', "incorrectCount" integer NOT NULL DEFAULT '0', "lastPracticedAt" TIMESTAMP WITH TIME ZONE, "nextReviewAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_894528118657790715ffd5ff284" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_20cc6e63af6f09fbed6ef17ef5" ON "user_mastery"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_mastery_user_type" ON "user_mastery"  ("userId", "targetType") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_mastery_target" ON "user_mastery"  ("userId", "targetType", "targetId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "vocabulary_relations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "vocabularyId" uuid NOT NULL, "relatedVocabularyId" uuid NOT NULL, "relationType" character varying(20) NOT NULL, CONSTRAINT "PK_7d32c9a608063ea49eff3ba60fd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5fac75c91ba20e2e274a620180" ON "vocabulary_relations"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_vocabulary_relations_link" ON "vocabulary_relations"  ("vocabularyId", "relatedVocabularyId", "relationType") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "vocabularies" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "headword" character varying(100) NOT NULL, "normalizedWord" character varying(100) NOT NULL, "partOfSpeech" character varying(30) NOT NULL, "ipaUk" character varying(100), "ipaUs" character varying(100), "audioUkUrl" text, "audioUsUrl" text, "definitionEn" text, "definitionVi" text, "meaningVi" text NOT NULL, "cefrLevel" character varying(10) NOT NULL DEFAULT 'B1', "frequencyLevel" integer NOT NULL DEFAULT '1', "examplesJson" jsonb, "collocationsJson" jsonb, "status" character varying(20) NOT NULL DEFAULT 'DRAFT', CONSTRAINT "PK_1f0c8d5539ccaf456ebf73cabb5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_06943f17800c28eeb4c819f34f" ON "vocabularies"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_vocabularies_status" ON "vocabularies"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_vocabularies_cefr_level" ON "vocabularies"  ("cefrLevel") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_vocabularies_norm_word" ON "vocabularies"  ("normalizedWord") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_vocabularies_word_pos_alive" ON "vocabularies"  ("normalizedWord", "partOfSpeech") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_vocabulary_states" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "vocabularyId" uuid NOT NULL, "srsState" character varying(20) NOT NULL DEFAULT 'new', "stability" numeric(8,4), "difficulty" numeric(8,4), "intervalDays" integer NOT NULL DEFAULT '0', "repetitionCount" integer NOT NULL DEFAULT '0', "lapseCount" integer NOT NULL DEFAULT '0', "correctCount" integer NOT NULL DEFAULT '0', "incorrectCount" integer NOT NULL DEFAULT '0', "lastReviewedAt" TIMESTAMP WITH TIME ZONE, "nextReviewAt" TIMESTAMP WITH TIME ZONE, "suspendedAt" TIMESTAMP WITH TIME ZONE, "isSaved" boolean NOT NULL DEFAULT false, "noteText" text, CONSTRAINT "PK_4416e149992c5fbe7e178bf77a9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_cbe51e94c566874899e3a06992" ON "user_vocabulary_states"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_vocabulary_states_srs" ON "user_vocabulary_states"  ("userId", "srsState") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_vocabulary_states_due" ON "user_vocabulary_states"  ("userId", "nextReviewAt") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_vocabulary_states_word" ON "user_vocabulary_states"  ("userId", "vocabularyId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "media_assets" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "ownerId" uuid, "assetType" character varying(20) NOT NULL, "storageProvider" character varying(30) NOT NULL, "storageKey" character varying(500) NOT NULL, "publicUrl" text, "originalFilename" character varying(255), "mimeType" character varying(100), "sizeBytes" bigint NOT NULL DEFAULT '0', "durationSeconds" integer, "checksum" character varying(128), "visibility" character varying(20) NOT NULL DEFAULT 'PRIVATE', "variantsJson" jsonb, CONSTRAINT "PK_ca47e9f67a5e5d8af1e75d66ee6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7ac07f8146b1b2d509a4a23b71" ON "media_assets"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_media_assets_checksum" ON "media_assets"  ("checksum") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_media_assets_owner" ON "media_assets"  ("ownerId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_media_assets_asset_type" ON "media_assets"  ("assetType") `,
    );
    await queryRunner.query(
      `CREATE TABLE "media_attachments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "ownerType" character varying(50) NOT NULL, "ownerId" uuid NOT NULL, "purpose" character varying(50) NOT NULL, "mediaAssetId" uuid NOT NULL, "sortOrder" integer NOT NULL DEFAULT '0', "caption" character varying(255), CONSTRAINT "PK_c0180c139bb436a433605c069ae" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ed82607a73f3ffd55f29fe6298" ON "media_attachments"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_media_attachments_owner" ON "media_attachments"  ("ownerType", "ownerId", "purpose", "sortOrder") `,
    );
    await queryRunner.query(
      `CREATE TABLE "contact_submissions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "name" character varying(255) NOT NULL, "email" character varying(255) NOT NULL, "phone" character varying(20), "subject" character varying(255), "message" text NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'NEW', "handledByUserId" uuid, "handledAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_5b7b44e69fd5866a5769aeeb9d8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5f0bd63150fa494f96fe00a8f5" ON "contact_submissions"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_contact_submissions_email" ON "contact_submissions"  ("email") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_contact_submissions_status" ON "contact_submissions"  ("status") `,
    );
    await queryRunner.query(
      `CREATE TABLE "notifications" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "userId" uuid NOT NULL, "type" character varying(50) NOT NULL, "title" character varying(255) NOT NULL, "body" text, "actionUrl" text, "dataJson" jsonb, "readAt" TIMESTAMP WITH TIME ZONE, "sentAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_831a5a06f879fb0bebf8965871" ON "notifications"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_notifications_type" ON "notifications"  ("type") `);
    await queryRunner.query(
      `CREATE INDEX "idx_notifications_user_read" ON "notifications"  ("userId", "readAt", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "organizations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "slug" character varying(150) NOT NULL, "logoUrl" text, "taxCode" character varying(50), "contactEmail" character varying(255), "contactPhone" character varying(20), "address" text, "status" character varying(20) NOT NULL DEFAULT 'active', CONSTRAINT "PK_6b031fcd0863e3f6b44230163f9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_404ec0c661e183132d6cc86578" ON "organizations"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_organizations_status" ON "organizations"  ("status") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_organizations_slug_alive" ON "organizations"  ("slug") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_organizations_code_alive" ON "organizations"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "organization_members" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "organizationId" uuid NOT NULL, "userId" uuid NOT NULL, "role" character varying(20) NOT NULL DEFAULT 'MEMBER', "joinedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_c2b39d5d072886a4d9c8105eb9a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_882b320f95e3375c4784434c28" ON "organization_members"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_organization_members_user" ON "organization_members"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_organization_members_link" ON "organization_members"  ("organizationId", "userId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "support_tickets" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "ticketNumber" character varying(30) NOT NULL, "userId" uuid NOT NULL, "category" character varying(50) NOT NULL, "subject" character varying(255) NOT NULL, "description" text, "status" character varying(20) NOT NULL DEFAULT 'OPEN', "priority" character varying(20) NOT NULL DEFAULT 'MEDIUM', "assignedToUserId" uuid, "relatedOrderId" uuid, "messageCount" integer NOT NULL DEFAULT '0', "lastMessageAt" TIMESTAMP WITH TIME ZONE, "firstRespondedAt" TIMESTAMP WITH TIME ZONE, "resolvedAt" TIMESTAMP WITH TIME ZONE, "closedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_942e8d8f5df86100471d2324643" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d68fa3b5c5b779854b344a4714" ON "support_tickets"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_support_tickets_assignee_status" ON "support_tickets"  ("assignedToUserId", "status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_support_tickets_user_status" ON "support_tickets"  ("userId", "status") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_support_tickets_number_alive" ON "support_tickets"  ("ticketNumber") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "support_ticket_messages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "supportTicketId" uuid NOT NULL, "senderUserId" uuid, "senderRole" character varying(20) NOT NULL, "content" text NOT NULL, "isInternalNote" boolean NOT NULL DEFAULT false, "sentAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_c3e561853b6b303f74fde5a3e1f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b833e772d1bab99a51495bacf6" ON "support_ticket_messages"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_support_ticket_messages_ticket" ON "support_ticket_messages"  ("supportTicketId", "sentAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "taxonomies" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "kind" character varying(20) NOT NULL, "parentId" uuid, "code" character varying(50), "slug" character varying(150) NOT NULL, "name" character varying(200) NOT NULL, "nameEn" character varying(200), "description" text, "sortOrder" integer NOT NULL DEFAULT '0', "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_f8c39bce97175559a2223be37f6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_39b14394214d1ef49d191fd661" ON "taxonomies"  ("createdAt") `,
    );
    await queryRunner.query(`CREATE INDEX "idx_taxonomies_parent" ON "taxonomies"  ("parentId") `);
    await queryRunner.query(`CREATE INDEX "idx_taxonomies_kind" ON "taxonomies"  ("kind") `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_taxonomies_kind_slug_alive" ON "taxonomies"  ("kind", "slug") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "content_taxonomies" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "taxonomyId" uuid NOT NULL, "entityType" character varying(50) NOT NULL, "entityId" uuid NOT NULL, CONSTRAINT "PK_fdca6086a3a8d11d8e3f2b712db" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_25a6ed2939871c37b01ab26795" ON "content_taxonomies"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_content_taxonomies_entity" ON "content_taxonomies"  ("entityType", "entityId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_content_taxonomies_link" ON "content_taxonomies"  ("taxonomyId", "entityType", "entityId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "vocabulary_deck_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "deckId" uuid NOT NULL, "vocabularyId" uuid NOT NULL, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_335f52ff5f255367fd0595e2df7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_71a63279ac139de1a476da15ae" ON "vocabulary_deck_items"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_vocabulary_deck_items_link" ON "vocabulary_deck_items"  ("deckId", "vocabularyId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "vocabulary_decks" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" character varying, "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT now(), "updatedBy" character varying, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" character varying, "isDeleted" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '0', "ownerType" character varying(20) NOT NULL DEFAULT 'system', "ownerId" uuid, "examTypeId" uuid, "slug" character varying(150) NOT NULL, "title" character varying(255) NOT NULL, "titleEn" character varying(255), "description" text, "thumbnailUrl" text, "cefrLevel" character varying(10), "visibility" character varying(20) NOT NULL DEFAULT 'PUBLIC', "itemCount" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_c5c3694af48869264b8dedac225" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_aa479691c52477134752fb1cce" ON "vocabulary_decks"  ("createdAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_vocabulary_decks_visibility" ON "vocabulary_decks"  ("visibility") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_vocabulary_decks_owner" ON "vocabulary_decks"  ("ownerType", "ownerId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_vocabulary_decks_slug_alive" ON "vocabulary_decks"  ("slug") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_structures" ADD CONSTRAINT "FK_d6f6e56855b54adf817c4886bc6" FOREIGN KEY ("examTypeId") REFERENCES "exam_types"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_structures" ADD CONSTRAINT "FK_5a6e6eb5246a0b3ef04440ac433" FOREIGN KEY ("parentId") REFERENCES "exam_structures"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "arena_match_participants" ADD CONSTRAINT "FK_7d31da4336c8ec4eecb90670dc9" FOREIGN KEY ("arenaMatchId") REFERENCES "arena_matches"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "arena_matches" ADD CONSTRAINT "FK_fc6560b87899b4e72de7720b3ac" FOREIGN KEY ("examStructureId") REFERENCES "exam_structures"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "arena_match_questions" ADD CONSTRAINT "FK_a6b317ca882835347f6e871493e" FOREIGN KEY ("arenaMatchId") REFERENCES "arena_matches"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "arena_match_answers" ADD CONSTRAINT "FK_77741a060b266c4f44b8d28506a" FOREIGN KEY ("arenaMatchQuestionId") REFERENCES "arena_match_questions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "answer_evaluations" ADD CONSTRAINT "FK_ba6da070cd51f1e43c5e71e72dd" FOREIGN KEY ("rubricId") REFERENCES "rubrics"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "attempt_answers" ADD CONSTRAINT "FK_c950b8d432eadd8fff44a8548aa" FOREIGN KEY ("attemptQuestionId") REFERENCES "attempt_questions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "attempt_questions" ADD CONSTRAINT "FK_7ab2c87cd36391748c0388bc432" FOREIGN KEY ("attemptId") REFERENCES "assessment_attempts"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "question_options" ADD CONSTRAINT "FK_9603921362dc02d60f7e779b6ea" FOREIGN KEY ("questionVersionId") REFERENCES "question_versions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_segments" ADD CONSTRAINT "FK_547c96a4fd5052c6e2bd6ef1f49" FOREIGN KEY ("questionGroupId") REFERENCES "question_groups"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "question_groups" ADD CONSTRAINT "FK_0434b73585942e40ea985f524f9" FOREIGN KEY ("examTypeId") REFERENCES "exam_types"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "question_groups" ADD CONSTRAINT "FK_b9b75b9d6bd879bc0784fbe6e05" FOREIGN KEY ("examStructureId") REFERENCES "exam_structures"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "questions" ADD CONSTRAINT "FK_ae9b38baab85896f7d871f0b958" FOREIGN KEY ("questionGroupId") REFERENCES "question_groups"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "questions" ADD CONSTRAINT "FK_1ada67bbc94cbc743fec00448f3" FOREIGN KEY ("examTypeId") REFERENCES "exam_types"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "questions" ADD CONSTRAINT "FK_3ffff18cc8d5f4d4fddbaf9b898" FOREIGN KEY ("examStructureId") REFERENCES "exam_structures"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "question_versions" ADD CONSTRAINT "FK_78bb84eef58e712e849d491290d" FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessment_items" ADD CONSTRAINT "FK_70a5de01ec7d8308656da47465a" FOREIGN KEY ("assessmentSectionId") REFERENCES "assessment_sections"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessment_items" ADD CONSTRAINT "FK_5b8fd93dec4b8de173451ccbaf3" FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessment_items" ADD CONSTRAINT "FK_fe54165ae460c417ed07f63b5e4" FOREIGN KEY ("questionVersionId") REFERENCES "question_versions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessment_sections" ADD CONSTRAINT "FK_086c50d5b6fe1c7ec7ca80741db" FOREIGN KEY ("assessmentId") REFERENCES "assessments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessment_sections" ADD CONSTRAINT "FK_f06e519058767b9e6bfb94cf807" FOREIGN KEY ("examStructureId") REFERENCES "exam_structures"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessments" ADD CONSTRAINT "FK_e94061037095f76f4e4fb80c819" FOREIGN KEY ("examTypeId") REFERENCES "exam_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessment_attempts" ADD CONSTRAINT "FK_e2ccc71e44abf94340bbfdc1007" FOREIGN KEY ("assessmentId") REFERENCES "assessments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "FK_8481388d6325e752cd4d7e26c6d" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_roles" ADD CONSTRAINT "FK_472b25323af01488f1f66a06b67" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_roles" ADD CONSTRAINT "FK_86033897c009fcca8b6505d6be2" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_sessions" ADD CONSTRAINT "FK_55fa4db8406ed66bc7044328427" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "verification_codes" ADD CONSTRAINT "FK_9a854eeb4598a22d554ecfe6e81" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "oauth_accounts" ADD CONSTRAINT "FK_4c22f13249ce02f89dc6d226e9c" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "classroom_members" ADD CONSTRAINT "FK_07140dbf1e25e57986bb1d3afb7" FOREIGN KEY ("classroomId") REFERENCES "classrooms"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "assignments" ADD CONSTRAINT "FK_0f17cfc7f30874d8eff2855a24f" FOREIGN KEY ("classroomId") REFERENCES "classrooms"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "assignment_submissions" ADD CONSTRAINT "FK_6e8a68594fde52f61876a40489c" FOREIGN KEY ("assignmentId") REFERENCES "assignments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_transactions" ADD CONSTRAINT "FK_5b3faf4bb5e17cf8fd691bf9512" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD CONSTRAINT "FK_f1d359a55923bb45b057fbdab0d" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_prices" ADD CONSTRAINT "FK_08b505f0f33710eb52a6f34ada4" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_entitlements" ADD CONSTRAINT "FK_a4cff1564ae87c5f9c4adcbe98d" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "conversation_participants" ADD CONSTRAINT "FK_4453e20858b14ab765a09ad728c" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "conversations" ADD CONSTRAINT "FK_3ee9031a9f6f84927b14097a852" FOREIGN KEY ("personaId") REFERENCES "ai_tutor_personas"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "conversation_messages" ADD CONSTRAINT "FK_f5045a77718bdb593f309a1e258" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lesson_blocks" ADD CONSTRAINT "FK_1490b41c5b3e6e9d863224948e8" FOREIGN KEY ("lessonId") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lesson_blocks" ADD CONSTRAINT "FK_4bf35ef18c87cba9cf580f80eb8" FOREIGN KEY ("questionGroupId") REFERENCES "question_groups"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lessons" ADD CONSTRAINT "FK_ff3581b01ca8f68af712906c6c4" FOREIGN KEY ("courseSectionId") REFERENCES "course_sections"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_sections" ADD CONSTRAINT "FK_86cf0cbf22034eea0ec79ab7ab3" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "courses" ADD CONSTRAINT "FK_7ff48f6ff85d8d35f004ebec7e0" FOREIGN KEY ("examTypeId") REFERENCES "exam_types"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_enrollments" ADD CONSTRAINT "FK_d77e489db35c7d325700d799be6" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_reviews" ADD CONSTRAINT "FK_2e14b15c1658e0b78a86df473d9" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lesson_progress" ADD CONSTRAINT "FK_df13299d2740b302dd44a368df9" FOREIGN KEY ("lessonId") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_achievements" ADD CONSTRAINT "FK_6a5a5816f54d0044ba5f3dc2b74" FOREIGN KEY ("achievementId") REFERENCES "achievements"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_daily_challenge_progress" ADD CONSTRAINT "FK_45f47f1714182d6f50da19593da" FOREIGN KEY ("dailyChallengeId") REFERENCES "daily_challenges"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "grammar_topics" ADD CONSTRAINT "FK_6ca29a272d0246c27c715cbc065" FOREIGN KEY ("parentId") REFERENCES "grammar_topics"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "grammar_structures" ADD CONSTRAINT "FK_3c89b02670180c043418f473c50" FOREIGN KEY ("grammarTopicId") REFERENCES "grammar_topics"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_learning_goals" ADD CONSTRAINT "FK_e8126d19e66c64705496fc8e777" FOREIGN KEY ("examTypeId") REFERENCES "exam_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "learning_paths" ADD CONSTRAINT "FK_ef34f5a9ee6b4620067e860f184" FOREIGN KEY ("goalId") REFERENCES "user_learning_goals"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "learning_path_items" ADD CONSTRAINT "FK_18faec29e569d6ecb178e225b54" FOREIGN KEY ("learningPathId") REFERENCES "learning_paths"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "study_session_items" ADD CONSTRAINT "FK_7e7e7cf56406399052a3e90eaa9" FOREIGN KEY ("studySessionId") REFERENCES "study_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocabulary_relations" ADD CONSTRAINT "FK_b6ab47001e7c050e0b5f63049c3" FOREIGN KEY ("vocabularyId") REFERENCES "vocabularies"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocabulary_relations" ADD CONSTRAINT "FK_bccba6f10aae56be49a9b92076b" FOREIGN KEY ("relatedVocabularyId") REFERENCES "vocabularies"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_vocabulary_states" ADD CONSTRAINT "FK_56c0f71029a5df6a78d89e11782" FOREIGN KEY ("vocabularyId") REFERENCES "vocabularies"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "media_attachments" ADD CONSTRAINT "FK_536f817a8de592e2d29c6d46778" FOREIGN KEY ("mediaAssetId") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "organization_members" ADD CONSTRAINT "FK_5652c2c6b066835b6c500d0d83f" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "support_ticket_messages" ADD CONSTRAINT "FK_02ebcf81f4869f063e32f6f64c3" FOREIGN KEY ("supportTicketId") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "taxonomies" ADD CONSTRAINT "FK_7656a0c66f6729e850e2a059e43" FOREIGN KEY ("parentId") REFERENCES "taxonomies"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_taxonomies" ADD CONSTRAINT "FK_29c2f10fbc0249c691984c7139c" FOREIGN KEY ("taxonomyId") REFERENCES "taxonomies"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocabulary_deck_items" ADD CONSTRAINT "FK_bffbf1d84a689fc3cb5fc0ad75d" FOREIGN KEY ("deckId") REFERENCES "vocabulary_decks"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocabulary_deck_items" ADD CONSTRAINT "FK_8acf5a81f6f07319f0ea03632e4" FOREIGN KEY ("vocabularyId") REFERENCES "vocabularies"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocabulary_decks" ADD CONSTRAINT "FK_7870c5906769a6179593c03ed7e" FOREIGN KEY ("examTypeId") REFERENCES "exam_types"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "vocabulary_decks" DROP CONSTRAINT "FK_7870c5906769a6179593c03ed7e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocabulary_deck_items" DROP CONSTRAINT "FK_8acf5a81f6f07319f0ea03632e4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocabulary_deck_items" DROP CONSTRAINT "FK_bffbf1d84a689fc3cb5fc0ad75d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_taxonomies" DROP CONSTRAINT "FK_29c2f10fbc0249c691984c7139c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "taxonomies" DROP CONSTRAINT "FK_7656a0c66f6729e850e2a059e43"`,
    );
    await queryRunner.query(
      `ALTER TABLE "support_ticket_messages" DROP CONSTRAINT "FK_02ebcf81f4869f063e32f6f64c3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "organization_members" DROP CONSTRAINT "FK_5652c2c6b066835b6c500d0d83f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "media_attachments" DROP CONSTRAINT "FK_536f817a8de592e2d29c6d46778"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_vocabulary_states" DROP CONSTRAINT "FK_56c0f71029a5df6a78d89e11782"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocabulary_relations" DROP CONSTRAINT "FK_bccba6f10aae56be49a9b92076b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocabulary_relations" DROP CONSTRAINT "FK_b6ab47001e7c050e0b5f63049c3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "study_session_items" DROP CONSTRAINT "FK_7e7e7cf56406399052a3e90eaa9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "learning_path_items" DROP CONSTRAINT "FK_18faec29e569d6ecb178e225b54"`,
    );
    await queryRunner.query(
      `ALTER TABLE "learning_paths" DROP CONSTRAINT "FK_ef34f5a9ee6b4620067e860f184"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_learning_goals" DROP CONSTRAINT "FK_e8126d19e66c64705496fc8e777"`,
    );
    await queryRunner.query(
      `ALTER TABLE "grammar_structures" DROP CONSTRAINT "FK_3c89b02670180c043418f473c50"`,
    );
    await queryRunner.query(
      `ALTER TABLE "grammar_topics" DROP CONSTRAINT "FK_6ca29a272d0246c27c715cbc065"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_daily_challenge_progress" DROP CONSTRAINT "FK_45f47f1714182d6f50da19593da"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_achievements" DROP CONSTRAINT "FK_6a5a5816f54d0044ba5f3dc2b74"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lesson_progress" DROP CONSTRAINT "FK_df13299d2740b302dd44a368df9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_reviews" DROP CONSTRAINT "FK_2e14b15c1658e0b78a86df473d9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_enrollments" DROP CONSTRAINT "FK_d77e489db35c7d325700d799be6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "courses" DROP CONSTRAINT "FK_7ff48f6ff85d8d35f004ebec7e0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_sections" DROP CONSTRAINT "FK_86cf0cbf22034eea0ec79ab7ab3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lessons" DROP CONSTRAINT "FK_ff3581b01ca8f68af712906c6c4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lesson_blocks" DROP CONSTRAINT "FK_4bf35ef18c87cba9cf580f80eb8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lesson_blocks" DROP CONSTRAINT "FK_1490b41c5b3e6e9d863224948e8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "conversation_messages" DROP CONSTRAINT "FK_f5045a77718bdb593f309a1e258"`,
    );
    await queryRunner.query(
      `ALTER TABLE "conversations" DROP CONSTRAINT "FK_3ee9031a9f6f84927b14097a852"`,
    );
    await queryRunner.query(
      `ALTER TABLE "conversation_participants" DROP CONSTRAINT "FK_4453e20858b14ab765a09ad728c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_entitlements" DROP CONSTRAINT "FK_a4cff1564ae87c5f9c4adcbe98d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_prices" DROP CONSTRAINT "FK_08b505f0f33710eb52a6f34ada4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP CONSTRAINT "FK_f1d359a55923bb45b057fbdab0d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_transactions" DROP CONSTRAINT "FK_5b3faf4bb5e17cf8fd691bf9512"`,
    );
    await queryRunner.query(
      `ALTER TABLE "assignment_submissions" DROP CONSTRAINT "FK_6e8a68594fde52f61876a40489c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "assignments" DROP CONSTRAINT "FK_0f17cfc7f30874d8eff2855a24f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "classroom_members" DROP CONSTRAINT "FK_07140dbf1e25e57986bb1d3afb7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "oauth_accounts" DROP CONSTRAINT "FK_4c22f13249ce02f89dc6d226e9c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "verification_codes" DROP CONSTRAINT "FK_9a854eeb4598a22d554ecfe6e81"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_sessions" DROP CONSTRAINT "FK_55fa4db8406ed66bc7044328427"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_roles" DROP CONSTRAINT "FK_86033897c009fcca8b6505d6be2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_roles" DROP CONSTRAINT "FK_472b25323af01488f1f66a06b67"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT "FK_8481388d6325e752cd4d7e26c6d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessment_attempts" DROP CONSTRAINT "FK_e2ccc71e44abf94340bbfdc1007"`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessments" DROP CONSTRAINT "FK_e94061037095f76f4e4fb80c819"`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessment_sections" DROP CONSTRAINT "FK_f06e519058767b9e6bfb94cf807"`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessment_sections" DROP CONSTRAINT "FK_086c50d5b6fe1c7ec7ca80741db"`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessment_items" DROP CONSTRAINT "FK_fe54165ae460c417ed07f63b5e4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessment_items" DROP CONSTRAINT "FK_5b8fd93dec4b8de173451ccbaf3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "assessment_items" DROP CONSTRAINT "FK_70a5de01ec7d8308656da47465a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "question_versions" DROP CONSTRAINT "FK_78bb84eef58e712e849d491290d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "questions" DROP CONSTRAINT "FK_3ffff18cc8d5f4d4fddbaf9b898"`,
    );
    await queryRunner.query(
      `ALTER TABLE "questions" DROP CONSTRAINT "FK_1ada67bbc94cbc743fec00448f3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "questions" DROP CONSTRAINT "FK_ae9b38baab85896f7d871f0b958"`,
    );
    await queryRunner.query(
      `ALTER TABLE "question_groups" DROP CONSTRAINT "FK_b9b75b9d6bd879bc0784fbe6e05"`,
    );
    await queryRunner.query(
      `ALTER TABLE "question_groups" DROP CONSTRAINT "FK_0434b73585942e40ea985f524f9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_segments" DROP CONSTRAINT "FK_547c96a4fd5052c6e2bd6ef1f49"`,
    );
    await queryRunner.query(
      `ALTER TABLE "question_options" DROP CONSTRAINT "FK_9603921362dc02d60f7e779b6ea"`,
    );
    await queryRunner.query(
      `ALTER TABLE "attempt_questions" DROP CONSTRAINT "FK_7ab2c87cd36391748c0388bc432"`,
    );
    await queryRunner.query(
      `ALTER TABLE "attempt_answers" DROP CONSTRAINT "FK_c950b8d432eadd8fff44a8548aa"`,
    );
    await queryRunner.query(
      `ALTER TABLE "answer_evaluations" DROP CONSTRAINT "FK_ba6da070cd51f1e43c5e71e72dd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arena_match_answers" DROP CONSTRAINT "FK_77741a060b266c4f44b8d28506a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arena_match_questions" DROP CONSTRAINT "FK_a6b317ca882835347f6e871493e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arena_matches" DROP CONSTRAINT "FK_fc6560b87899b4e72de7720b3ac"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arena_match_participants" DROP CONSTRAINT "FK_7d31da4336c8ec4eecb90670dc9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_structures" DROP CONSTRAINT "FK_5a6e6eb5246a0b3ef04440ac433"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_structures" DROP CONSTRAINT "FK_d6f6e56855b54adf817c4886bc6"`,
    );
    await queryRunner.query(`DROP INDEX "public"."uq_vocabulary_decks_slug_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_vocabulary_decks_owner"`);
    await queryRunner.query(`DROP INDEX "public"."idx_vocabulary_decks_visibility"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_aa479691c52477134752fb1cce"`);
    await queryRunner.query(`DROP TABLE "vocabulary_decks"`);
    await queryRunner.query(`DROP INDEX "public"."uq_vocabulary_deck_items_link"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_71a63279ac139de1a476da15ae"`);
    await queryRunner.query(`DROP TABLE "vocabulary_deck_items"`);
    await queryRunner.query(`DROP INDEX "public"."uq_content_taxonomies_link"`);
    await queryRunner.query(`DROP INDEX "public"."idx_content_taxonomies_entity"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_25a6ed2939871c37b01ab26795"`);
    await queryRunner.query(`DROP TABLE "content_taxonomies"`);
    await queryRunner.query(`DROP INDEX "public"."uq_taxonomies_kind_slug_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_taxonomies_kind"`);
    await queryRunner.query(`DROP INDEX "public"."idx_taxonomies_parent"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_39b14394214d1ef49d191fd661"`);
    await queryRunner.query(`DROP TABLE "taxonomies"`);
    await queryRunner.query(`DROP INDEX "public"."idx_support_ticket_messages_ticket"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_b833e772d1bab99a51495bacf6"`);
    await queryRunner.query(`DROP TABLE "support_ticket_messages"`);
    await queryRunner.query(`DROP INDEX "public"."uq_support_tickets_number_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_support_tickets_user_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_support_tickets_assignee_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d68fa3b5c5b779854b344a4714"`);
    await queryRunner.query(`DROP TABLE "support_tickets"`);
    await queryRunner.query(`DROP INDEX "public"."uq_organization_members_link"`);
    await queryRunner.query(`DROP INDEX "public"."idx_organization_members_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_882b320f95e3375c4784434c28"`);
    await queryRunner.query(`DROP TABLE "organization_members"`);
    await queryRunner.query(`DROP INDEX "public"."uq_organizations_code_alive"`);
    await queryRunner.query(`DROP INDEX "public"."uq_organizations_slug_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_organizations_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_404ec0c661e183132d6cc86578"`);
    await queryRunner.query(`DROP TABLE "organizations"`);
    await queryRunner.query(`DROP INDEX "public"."idx_notifications_user_read"`);
    await queryRunner.query(`DROP INDEX "public"."idx_notifications_type"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_831a5a06f879fb0bebf8965871"`);
    await queryRunner.query(`DROP TABLE "notifications"`);
    await queryRunner.query(`DROP INDEX "public"."idx_contact_submissions_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_contact_submissions_email"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5f0bd63150fa494f96fe00a8f5"`);
    await queryRunner.query(`DROP TABLE "contact_submissions"`);
    await queryRunner.query(`DROP INDEX "public"."idx_media_attachments_owner"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ed82607a73f3ffd55f29fe6298"`);
    await queryRunner.query(`DROP TABLE "media_attachments"`);
    await queryRunner.query(`DROP INDEX "public"."idx_media_assets_asset_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_media_assets_owner"`);
    await queryRunner.query(`DROP INDEX "public"."idx_media_assets_checksum"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_7ac07f8146b1b2d509a4a23b71"`);
    await queryRunner.query(`DROP TABLE "media_assets"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_vocabulary_states_word"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_vocabulary_states_due"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_vocabulary_states_srs"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_cbe51e94c566874899e3a06992"`);
    await queryRunner.query(`DROP TABLE "user_vocabulary_states"`);
    await queryRunner.query(`DROP INDEX "public"."uq_vocabularies_word_pos_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_vocabularies_norm_word"`);
    await queryRunner.query(`DROP INDEX "public"."idx_vocabularies_cefr_level"`);
    await queryRunner.query(`DROP INDEX "public"."idx_vocabularies_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_06943f17800c28eeb4c819f34f"`);
    await queryRunner.query(`DROP TABLE "vocabularies"`);
    await queryRunner.query(`DROP INDEX "public"."uq_vocabulary_relations_link"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5fac75c91ba20e2e274a620180"`);
    await queryRunner.query(`DROP TABLE "vocabulary_relations"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_mastery_target"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_mastery_user_type"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_20cc6e63af6f09fbed6ef17ef5"`);
    await queryRunner.query(`DROP TABLE "user_mastery"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_error_items_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_error_items_unresolved"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_error_items_error_type"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_853ef4034394c4c67d7a05e274"`);
    await queryRunner.query(`DROP TABLE "user_error_items"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_daily_activities_date"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_daily_activities_user_date"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_b0f02238fde931f9b31a8717a8"`);
    await queryRunner.query(`DROP TABLE "user_daily_activities"`);
    await queryRunner.query(`DROP INDEX "public"."idx_study_session_items_session"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f9416a11ebead48949907d41b5"`);
    await queryRunner.query(`DROP TABLE "study_session_items"`);
    await queryRunner.query(`DROP INDEX "public"."idx_study_sessions_user_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_study_sessions_started"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_0ad7f6fef19fdaa84006bb327b"`);
    await queryRunner.query(`DROP TABLE "study_sessions"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learning_path_items_path"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learning_path_items_scheduled"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_87fc66a870a8e007b87a4a6c60"`);
    await queryRunner.query(`DROP TABLE "learning_path_items"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learning_paths_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_learning_paths_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8e87ba6047d885048233e6eb5b"`);
    await queryRunner.query(`DROP TABLE "learning_paths"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_learning_goals_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_learning_goals_current"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_83a0c5a46d259ae59d62fb3a6b"`);
    await queryRunner.query(`DROP TABLE "user_learning_goals"`);
    await queryRunner.query(`DROP INDEX "public"."idx_grammar_structures_topic"`);
    await queryRunner.query(`DROP INDEX "public"."idx_grammar_structures_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9e4a3d19863453724c2ff20931"`);
    await queryRunner.query(`DROP TABLE "grammar_structures"`);
    await queryRunner.query(`DROP INDEX "public"."uq_grammar_topics_slug_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_grammar_topics_parent"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8990eade202ce0f8626edd12e0"`);
    await queryRunner.query(`DROP TABLE "grammar_topics"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_gamification_stats_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_gamification_stats_points"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e0d3f3253344b509e218b232d5"`);
    await queryRunner.query(`DROP TABLE "user_gamification_stats"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_daily_challenge_progress_link"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_97a25546def5c09108f7424e1c"`);
    await queryRunner.query(`DROP TABLE "user_daily_challenge_progress"`);
    await queryRunner.query(`DROP INDEX "public"."uq_user_achievements_link"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_achievements_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_b5907b3b658eb6d4247e10113b"`);
    await queryRunner.query(`DROP TABLE "user_achievements"`);
    await queryRunner.query(`DROP INDEX "public"."idx_point_ledger_entries_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_point_ledger_entries_reason"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_4d3945bb65a0e985b282a55a59"`);
    await queryRunner.query(`DROP TABLE "point_ledger_entries"`);
    await queryRunner.query(`DROP INDEX "public"."uq_achievements_code_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_achievements_category"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e09426a3f8d0409d2e6e0a7b37"`);
    await queryRunner.query(`DROP TABLE "achievements"`);
    await queryRunner.query(`DROP INDEX "public"."uq_leaderboard_snapshots_entry"`);
    await queryRunner.query(`DROP INDEX "public"."idx_leaderboard_snapshots_board"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2961a8c6535fd44c6de8eef88e"`);
    await queryRunner.query(`DROP TABLE "leaderboard_snapshots"`);
    await queryRunner.query(`DROP INDEX "public"."uq_daily_challenges_code_date"`);
    await queryRunner.query(`DROP INDEX "public"."idx_daily_challenges_active_date"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_32df9079fc9827a7ad0be9772f"`);
    await queryRunner.query(`DROP TABLE "daily_challenges"`);
    await queryRunner.query(`DROP INDEX "public"."uq_lesson_progress_user_lesson"`);
    await queryRunner.query(`DROP INDEX "public"."idx_lesson_progress_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a337c050318d15487544b39858"`);
    await queryRunner.query(`DROP TABLE "lesson_progress"`);
    await queryRunner.query(`DROP INDEX "public"."uq_course_reviews_course_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_course_reviews_course"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8fb95aea141fbcbf3a9bc6d99a"`);
    await queryRunner.query(`DROP TABLE "course_reviews"`);
    await queryRunner.query(`DROP INDEX "public"."uq_course_enrollments_user_course"`);
    await queryRunner.query(`DROP INDEX "public"."idx_course_enrollments_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6fb65f3c084e7f721b4135f260"`);
    await queryRunner.query(`DROP TABLE "course_enrollments"`);
    await queryRunner.query(`DROP INDEX "public"."uq_courses_code_alive"`);
    await queryRunner.query(`DROP INDEX "public"."uq_courses_slug_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_courses_exam_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_courses_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_26990b4a9cf9ed64157a1c6296"`);
    await queryRunner.query(`DROP TABLE "courses"`);
    await queryRunner.query(`DROP INDEX "public"."idx_course_sections_course"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_afed5e391bfc80247650a8129d"`);
    await queryRunner.query(`DROP TABLE "course_sections"`);
    await queryRunner.query(`DROP INDEX "public"."idx_lessons_section"`);
    await queryRunner.query(`DROP INDEX "public"."idx_lessons_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_20b631711e9640d7ff2c015110"`);
    await queryRunner.query(`DROP TABLE "lessons"`);
    await queryRunner.query(`DROP INDEX "public"."idx_lesson_blocks_lesson"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a53bfb0dc4bdf5d3bb1c1b376e"`);
    await queryRunner.query(`DROP TABLE "lesson_blocks"`);
    await queryRunner.query(`DROP INDEX "public"."idx_conversation_messages_conversation"`);
    await queryRunner.query(`DROP INDEX "public"."idx_conversation_messages_sender"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_7340aff0cd1dfc398e5b487bb5"`);
    await queryRunner.query(`DROP TABLE "conversation_messages"`);
    await queryRunner.query(`DROP INDEX "public"."idx_conversations_type_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_conversations_host"`);
    await queryRunner.query(`DROP INDEX "public"."idx_conversations_classroom"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_682fd75da533261f7dac76da8a"`);
    await queryRunner.query(`DROP TABLE "conversations"`);
    await queryRunner.query(`DROP INDEX "public"."uq_conversation_participants_link"`);
    await queryRunner.query(`DROP INDEX "public"."idx_conversation_participants_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_05f8507acf661d00d6e2678252"`);
    await queryRunner.query(`DROP TABLE "conversation_participants"`);
    await queryRunner.query(`DROP INDEX "public"."uq_ai_tutor_personas_code_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_ai_tutor_personas_is_active"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e17b7883b6d71926e1ea3d041e"`);
    await queryRunner.query(`DROP TABLE "ai_tutor_personas"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_entitlements_lookup"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_entitlements_expires"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_80479db180b5931a20b9190e0d"`);
    await queryRunner.query(`DROP TABLE "user_entitlements"`);
    await queryRunner.query(`DROP INDEX "public"."uq_referral_codes_user_alive"`);
    await queryRunner.query(`DROP INDEX "public"."uq_referral_codes_code_alive"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d17ef0cf9bf31257937446799a"`);
    await queryRunner.query(`DROP TABLE "referral_codes"`);
    await queryRunner.query(`DROP INDEX "public"."idx_product_entitlements_product"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f3cbd8c11cdeb96893e17d864c"`);
    await queryRunner.query(`DROP TABLE "product_entitlements"`);
    await queryRunner.query(`DROP INDEX "public"."uq_products_code_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_products_type"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_63fcb3d8806a6efd53dbc67430"`);
    await queryRunner.query(`DROP TABLE "products"`);
    await queryRunner.query(`DROP INDEX "public"."idx_product_prices_product"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c05c9ca457fb4a982f08f3619d"`);
    await queryRunner.query(`DROP TABLE "product_prices"`);
    await queryRunner.query(`DROP INDEX "public"."idx_order_items_order"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9a05306052b5c834bf253bd63a"`);
    await queryRunner.query(`DROP TABLE "order_items"`);
    await queryRunner.query(`DROP INDEX "public"."uq_orders_number_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_orders_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_orders_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_1f4b9818a08b822a31493fdee9"`);
    await queryRunner.query(`DROP TABLE "orders"`);
    await queryRunner.query(`DROP INDEX "public"."idx_payment_transactions_order"`);
    await queryRunner.query(`DROP INDEX "public"."idx_payment_transactions_external_ref"`);
    await queryRunner.query(`DROP INDEX "public"."idx_payment_transactions_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_3cbf41030b760b217db8dfae1e"`);
    await queryRunner.query(`DROP TABLE "payment_transactions"`);
    await queryRunner.query(`DROP INDEX "public"."uq_coupons_code_alive"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_26edbd6ee071c9b03442a6ae71"`);
    await queryRunner.query(`DROP TABLE "coupons"`);
    await queryRunner.query(`DROP INDEX "public"."uq_content_pages_slug_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_content_pages_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f7e129c46933cc702bae705c5c"`);
    await queryRunner.query(`DROP TABLE "content_pages"`);
    await queryRunner.query(`DROP INDEX "public"."uq_assignment_submissions_link"`);
    await queryRunner.query(`DROP INDEX "public"."idx_assignment_submissions_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_0bf17f7bbe913dfb9e4cf80383"`);
    await queryRunner.query(`DROP TABLE "assignment_submissions"`);
    await queryRunner.query(`DROP INDEX "public"."idx_assignments_classroom"`);
    await queryRunner.query(`DROP INDEX "public"."idx_assignments_due_at"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_cf914dae9013d93530d0bf0855"`);
    await queryRunner.query(`DROP TABLE "assignments"`);
    await queryRunner.query(`DROP INDEX "public"."uq_classrooms_code_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_classrooms_teacher"`);
    await queryRunner.query(`DROP INDEX "public"."idx_classrooms_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_042830a48f40805a6c1b4e1a6c"`);
    await queryRunner.query(`DROP TABLE "classrooms"`);
    await queryRunner.query(`DROP INDEX "public"."uq_classroom_members_link"`);
    await queryRunner.query(`DROP INDEX "public"."idx_classroom_members_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ab5faa453d6e30921e10ef7799"`);
    await queryRunner.query(`DROP TABLE "classroom_members"`);
    await queryRunner.query(`DROP INDEX "public"."uq_oauth_accounts_provider_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9e01928f54297d152f707a56f2"`);
    await queryRunner.query(`DROP TABLE "oauth_accounts"`);
    await queryRunner.query(`DROP INDEX "public"."idx_users_email"`);
    await queryRunner.query(`DROP INDEX "public"."idx_users_phone"`);
    await queryRunner.query(`DROP INDEX "public"."uq_users_username_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_users_is_deleted"`);
    await queryRunner.query(`DROP INDEX "public"."idx_users_created_at"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_204e9b624861ff4a5b26819210"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP INDEX "public"."idx_verification_codes_user_purpose"`);
    await queryRunner.query(`DROP INDEX "public"."idx_verification_codes_expires_at"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_582867db8ff0f4a6172a308496"`);
    await queryRunner.query(`DROP TABLE "verification_codes"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_sessions_user_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_sessions_token_hash"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_sessions_expires_at"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_7cd9e4f815798aa97cadbef9ce"`);
    await queryRunner.query(`DROP TABLE "user_sessions"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_roles_unique"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_roles_user_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_user_roles_role_id"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_03909444553db7eeb2fb420c43"`);
    await queryRunner.query(`DROP TABLE "user_roles"`);
    await queryRunner.query(`DROP INDEX "public"."idx_roles_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_4d018866397b1e7e78d03b4566"`);
    await queryRunner.query(`DROP TABLE "roles"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_08a7edf3f92da584c47ac94480"`);
    await queryRunner.query(`DROP TABLE "user_profiles"`);
    await queryRunner.query(`DROP INDEX "public"."uq_assessment_attempts_number"`);
    await queryRunner.query(`DROP INDEX "public"."idx_assessment_attempts_user"`);
    await queryRunner.query(`DROP INDEX "public"."idx_assessment_attempts_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f56abb1670cd4de95ca8805521"`);
    await queryRunner.query(`DROP TABLE "assessment_attempts"`);
    await queryRunner.query(`DROP INDEX "public"."uq_assessments_slug_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_assessments_exam_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_assessments_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_assessments_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5b842a1a16b55c8fa677fd4510"`);
    await queryRunner.query(`DROP TABLE "assessments"`);
    await queryRunner.query(`DROP INDEX "public"."idx_assessment_sections_assessment"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_0b4c182ec1a6db3a6cef57b53d"`);
    await queryRunner.query(`DROP TABLE "assessment_sections"`);
    await queryRunner.query(`DROP INDEX "public"."uq_assessment_items_section_question"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a46e0ddbc070f47308aa7bd154"`);
    await queryRunner.query(`DROP TABLE "assessment_items"`);
    await queryRunner.query(`DROP INDEX "public"."uq_question_versions_number"`);
    await queryRunner.query(`DROP INDEX "public"."idx_question_versions_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e3b0da1bcb12eba370c99c0447"`);
    await queryRunner.query(`DROP TABLE "question_versions"`);
    await queryRunner.query(`DROP INDEX "public"."idx_questions_question_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_questions_exam_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_questions_exam_structure"`);
    await queryRunner.query(`DROP INDEX "public"."idx_questions_group"`);
    await queryRunner.query(`DROP INDEX "public"."idx_questions_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d368912ef2183fa8196f642ee9"`);
    await queryRunner.query(`DROP TABLE "questions"`);
    await queryRunner.query(`DROP INDEX "public"."idx_question_groups_stimulus_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_question_groups_exam_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_question_groups_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ebaaf84b0ababb68e822619e57"`);
    await queryRunner.query(`DROP TABLE "question_groups"`);
    await queryRunner.query(`DROP INDEX "public"."uq_content_segments_group_order"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6653b3b184f0fc3d649f7698c9"`);
    await queryRunner.query(`DROP TABLE "content_segments"`);
    await queryRunner.query(`DROP INDEX "public"."uq_question_options_version_key"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_4a84f4c6ff36a8f06e59a82f47"`);
    await queryRunner.query(`DROP TABLE "question_options"`);
    await queryRunner.query(`DROP INDEX "public"."idx_attempt_questions_attempt"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2d7465fef66cf6d001edd51eaa"`);
    await queryRunner.query(`DROP TABLE "attempt_questions"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_14fc324c66d41133ae8ffc369a"`);
    await queryRunner.query(`DROP TABLE "attempt_answers"`);
    await queryRunner.query(`DROP INDEX "public"."idx_answer_evaluations_attempt_answer"`);
    await queryRunner.query(`DROP INDEX "public"."idx_answer_evaluations_session_item"`);
    await queryRunner.query(`DROP INDEX "public"."idx_answer_evaluations_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_3b6642243a0ea5347901b93f46"`);
    await queryRunner.query(`DROP TABLE "answer_evaluations"`);
    await queryRunner.query(`DROP INDEX "public"."uq_rubrics_code_alive"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ba7c709a66f7360180c4d1bcd9"`);
    await queryRunner.query(`DROP TABLE "rubrics"`);
    await queryRunner.query(`DROP INDEX "public"."uq_arena_ratings_user_structure"`);
    await queryRunner.query(`DROP INDEX "public"."idx_arena_ratings_elo"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_959eb997b8f01ba326d693f22e"`);
    await queryRunner.query(`DROP TABLE "arena_ratings"`);
    await queryRunner.query(`DROP INDEX "public"."idx_arena_queue_tickets_matching"`);
    await queryRunner.query(`DROP INDEX "public"."idx_arena_queue_tickets_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_44d30f0bb65ca18031374d1236"`);
    await queryRunner.query(`DROP TABLE "arena_queue_tickets"`);
    await queryRunner.query(`DROP INDEX "public"."uq_arena_match_answers_link"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_1f58fe3964d48c83cb078f4e09"`);
    await queryRunner.query(`DROP TABLE "arena_match_answers"`);
    await queryRunner.query(`DROP INDEX "public"."idx_arena_match_questions_match"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e04fd3acd6e91aa1053bd27a5f"`);
    await queryRunner.query(`DROP TABLE "arena_match_questions"`);
    await queryRunner.query(`DROP INDEX "public"."idx_arena_matches_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_arena_matches_structure"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_fd49a3131837154e3f8fbcf9d8"`);
    await queryRunner.query(`DROP TABLE "arena_matches"`);
    await queryRunner.query(`DROP INDEX "public"."uq_arena_match_participants_link"`);
    await queryRunner.query(`DROP INDEX "public"."idx_arena_match_participants_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ed57909e892a9bee8e998b7ffb"`);
    await queryRunner.query(`DROP TABLE "arena_match_participants"`);
    await queryRunner.query(`DROP INDEX "public"."uq_exam_structures_type_code_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_exam_structures_parent"`);
    await queryRunner.query(`DROP INDEX "public"."idx_exam_structures_node_type"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a338f0666207abcfd27a8c40ca"`);
    await queryRunner.query(`DROP TABLE "exam_structures"`);
    await queryRunner.query(`DROP INDEX "public"."uq_exam_types_code_alive"`);
    await queryRunner.query(`DROP INDEX "public"."idx_exam_types_is_active"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2bfbbc1fa85d3e1245c9d7e674"`);
    await queryRunner.query(`DROP TABLE "exam_types"`);
    await queryRunner.query(`DROP INDEX "public"."idx_arena_challenges_opponent"`);
    await queryRunner.query(`DROP INDEX "public"."idx_arena_challenges_challenger"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_b23431ea598ed05388e0bd7895"`);
    await queryRunner.query(`DROP TABLE "arena_challenges"`);
    await queryRunner.query(`DROP INDEX "public"."idx_action_logs_entity"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_10d92b765e7abe8548b8f57752"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_be0f0a3f3ea6c4baeb346085cd"`);
    await queryRunner.query(`DROP TABLE "action_logs"`);
  }
}
