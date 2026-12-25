import { Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

@Entity('user_courses')
@Index('uq_user_courses_link', ['userId', 'courseId'], { unique: true })
export class UserCourseEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  courseId: string;

  @Column({ type: 'boolean', default: false })
  isActive: boolean;

  @Column({ type: 'varchar', length: 20, nullable: true })
  goal?: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  examCode?: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  placementLevel?: string;

  @Column({ type: 'timestamptz', nullable: true })
  lastStudiedAt?: Date;
}

@Entity('user_lesson_progress')
@Index('uq_user_lesson_progress_link', ['userId', 'lessonId'], { unique: true })
@Index('idx_user_lesson_progress_course', ['userId', 'courseId'])
export class UserLessonProgressEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  courseId: string;

  @Column({ type: 'uuid' })
  lessonId: string;

  @Column({ type: 'int', default: 0 })
  bestAccuracy: number;

  @Column({ type: 'int', default: 0 })
  timesCompleted: number;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt?: Date;
}

@Entity('user_unit_progress')
@Index('uq_user_unit_progress_link', ['userId', 'unitId'], { unique: true })
@Index('idx_user_unit_progress_course', ['userId', 'courseId'])
export class UserUnitProgressEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  courseId: string;

  @Column({ type: 'uuid' })
  unitId: string;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt?: Date;

  /** Bỏ qua nhờ xếp lớp hoặc thi vượt. */
  @Column({ type: 'boolean', default: false })
  isSkipped: boolean;

  @Column({ type: 'jsonb', nullable: true })
  lastTest?: { accuracy: number; passed: boolean; at: string };
}

/** Phiên học. `exercises` là bản chụp gửi cho người học, dùng để chấm lại ở server. */
@Entity('learn_sessions')
@Index('idx_learn_sessions_user', ['userId', 'createdAt'])
@Index('idx_learn_sessions_open', ['userId', 'lessonId'], { where: '"completedAt" IS NULL' })
export class LearnSessionEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  /** LESSON | UNIT_TEST | JUMP | REVIEW | ITEMS */
  @Column({ type: 'varchar', length: 20 })
  type: string;

  @Column({ type: 'uuid', nullable: true })
  courseId?: string;

  @Column({ type: 'uuid', nullable: true })
  unitId?: string;

  @Column({ type: 'uuid', nullable: true })
  lessonId?: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'jsonb' })
  exercises: Record<string, any>[];

  @Column({ type: 'jsonb', default: () => "'{}'" })
  grades: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  result?: Record<string, any>;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt?: Date;
}

@Entity('answer_events')
@Index('uq_answer_events_client', ['sessionId', 'clientId'], { unique: true })
@Index('idx_answer_events_exercise', ['exerciseId', 'createdAt'])
@Index('idx_answer_events_user', ['userId', 'createdAt'])
export class AnswerEventEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  sessionId: string;

  @Column({ type: 'uuid' })
  exerciseId: string;

  @Column({ type: 'uuid' })
  clientId: string;

  @Column({ type: 'varchar', length: 5 })
  exerciseType: string;

  @Column({ type: 'jsonb' })
  itemIds: string[];

  @Column({ type: 'jsonb' })
  answer: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  answerText?: string;

  @Column({ type: 'boolean' })
  correct: boolean;

  @Column({ type: 'boolean', default: false })
  isSkipped: boolean;

  @Column({ type: 'int', default: 0 })
  durationMs: number;

  @Column({ type: 'boolean', default: false })
  hintUsed: boolean;

  @Column({ type: 'int', default: 1 })
  attempt: number;
}

@Entity('content_reports')
@Index('idx_content_reports_exercise', ['exerciseId'])
@Index('idx_content_reports_status', ['status'])
export class ContentReportEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  exerciseId: string;

  @Column({ type: 'uuid', nullable: true })
  sessionId?: string;

  @Column({ type: 'varchar', length: 30 })
  reason: string;

  @Column({ type: 'text', nullable: true })
  note?: string;

  @Column({ type: 'jsonb', nullable: true })
  answer?: Record<string, any>;

  @Column({ type: 'varchar', length: 20, default: 'OPEN' })
  status: string;
}

@Entity('placement_attempts')
@Index('idx_placement_attempts_user', ['userId', 'courseId', 'createdAt'])
export class PlacementAttemptEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  courseId: string;

  @Column({ type: 'varchar', length: 20, default: 'IN_PROGRESS' })
  status: string;

  @Column({ type: 'jsonb' })
  state: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  result?: Record<string, any>;

  @Column({ type: 'timestamptz', nullable: true })
  finishedAt?: Date;
}

@Entity('user_story_progress')
@Index('uq_user_story_progress_link', ['userId', 'storyId'], { unique: true })
export class UserStoryProgressEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  storyId: string;

  @Column({ type: 'int', default: 0 })
  bestCorrect: number;

  @Column({ type: 'int', default: 0 })
  timesCompleted: number;

  @Column({ type: 'timestamptz' })
  completedAt: Date;
}
