import { Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

@Entity('ai_usage_logs')
@Index('idx_ai_usage_logs_created', ['createdAt', 'feature'])
export class AiUsageLogEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 40 })
  feature: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  model?: string;

  @Column({ type: 'int', nullable: true })
  promptVersion?: number;

  @Column({ type: 'uuid', nullable: true })
  userId?: string;

  @Column({ type: 'int', default: 0 })
  promptTokens: number;

  @Column({ type: 'int', default: 0 })
  completionTokens: number;

  @Column({ type: 'int', default: 0 })
  latencyMs: number;

  /** null khi chưa khai báo đơn giá trong cấu hình hệ thống. */
  @Column({ type: 'double precision', nullable: true })
  cost?: number;

  @Column({ type: 'boolean', default: false })
  isCached: boolean;

  @Column({ type: 'boolean', default: true })
  isSuccess: boolean;
}

@Entity('ai_prompt_versions')
@Index('uq_ai_prompt_versions_no', ['feature', 'versionNo'], { unique: true })
export class AiPromptVersionEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 40 })
  feature: string;

  @Column({ type: 'int' })
  versionNo: number;

  @Column({ type: 'text' })
  content: string;

  /** DRAFT | LIVE | ROLLOUT | SUPERSEDED */
  @Column({ type: 'varchar', length: 20, default: 'DRAFT' })
  status: string;

  @Column({ type: 'int', default: 100 })
  rolloutPercent: number;
}

/** Lời giải thích đã sinh, dùng lại cho cùng một câu và cùng một lỗi sai. */
@Entity('ai_explanations')
@Index('uq_ai_explanations_key', ['cacheKey'], { unique: true })
@Index('idx_ai_explanations_exercise', ['exerciseId'])
export class AiExplanationEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 64 })
  cacheKey: string;

  @Column({ type: 'uuid' })
  exerciseId: string;

  @Column({ type: 'jsonb' })
  content: Record<string, any>;
}

@Entity('pronunciation_attempts')
@Index('idx_pronunciation_attempts_user', ['userId', 'createdAt'])
export class PronunciationAttemptEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'text' })
  text: string;

  @Column({ type: 'varchar', length: 10 })
  lang: string;

  @Column({ type: 'varchar', length: 20 })
  method: string;

  @Column({ type: 'int', nullable: true })
  score?: number;

  @Column({ type: 'jsonb' })
  result: Record<string, any>;

  @Column({ type: 'int', nullable: true })
  durationMs?: number;

  /** Chỉ có khi người học bật "Giữ bản ghi". Lưu trong DB để không có đường dẫn công khai. */
  @Column({ type: 'bytea', nullable: true, select: false })
  audio?: Buffer;

  @Column({ type: 'boolean', default: false })
  hasAudio: boolean;
}

@Entity('writing_submissions')
@Index('idx_writing_submissions_user', ['userId', 'createdAt'])
@Index('idx_writing_submissions_status', ['status'])
export class WritingSubmissionEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 10 })
  language: string;

  @Column({ type: 'varchar', length: 255 })
  promptTitle: string;

  @Column({ type: 'text' })
  promptText: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  examCode?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  taskType?: string;

  @Column({ type: 'uuid', nullable: true })
  assessmentId?: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'int' })
  wordCount: number;

  @Column({ type: 'int', nullable: true })
  minWords?: number;

  /** PENDING | GRADING | GRADED | FAILED */
  @Column({ type: 'varchar', length: 20, default: 'PENDING' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  result?: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  disputeNote?: string;
}
