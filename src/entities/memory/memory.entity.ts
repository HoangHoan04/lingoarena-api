import { Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

/** Thẻ nhớ FSRS: một dòng cho mỗi (người học, mục kiến thức, loại thẻ). */
@Entity('memory_cards')
@Index('uq_memory_cards_link', ['userId', 'itemId', 'cardType'], { unique: true })
@Index('idx_memory_cards_due', ['userId', 'due'])
export class MemoryCardEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  itemId: string;

  /** RECOGNITION | RECALL | LISTENING | WRITING */
  @Column({ type: 'varchar', length: 20 })
  cardType: string;

  /** Trạng thái ts-fsrs: 0 New, 1 Learning, 2 Review, 3 Relearning. */
  @Column({ type: 'int', default: 0 })
  state: number;

  @Column({ type: 'double precision', default: 0 })
  stability: number;

  @Column({ type: 'double precision', default: 0 })
  difficulty: number;

  @Column({ type: 'timestamptz' })
  due: Date;

  @Column({ type: 'timestamptz', nullable: true })
  lastReviewedAt?: Date;

  @Column({ type: 'int', default: 0 })
  reps: number;

  @Column({ type: 'int', default: 0 })
  lapses: number;

  @Column({ type: 'int', default: 0 })
  scheduledDays: number;

  @Column({ type: 'int', default: 0 })
  learningSteps: number;

  @Column({ type: 'int', default: 0 })
  wrongCount: number;
}

@Entity('review_logs')
@Index('idx_review_logs_user', ['userId', 'createdAt'])
@Index('idx_review_logs_card', ['cardId', 'createdAt'])
@Index('uq_review_logs_client', ['userId', 'clientId'], {
  unique: true,
  where: '"clientId" IS NOT NULL',
})
export class ReviewLogEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  cardId: string;

  @Column({ type: 'uuid' })
  itemId: string;

  @Column({ type: 'varchar', length: 10 })
  rating: string;

  @Column({ type: 'boolean' })
  correct: boolean;

  /** Trạng thái thẻ trước khi ôn, dùng tính tỷ lệ nhớ. */
  @Column({ type: 'int' })
  stateBefore: number;

  @Column({ type: 'double precision' })
  stability: number;

  @Column({ type: 'double precision' })
  difficulty: number;

  @Column({ type: 'int', default: 0 })
  durationMs: number;

  /** lesson | review | story | vocabulary | writing */
  @Column({ type: 'varchar', length: 20 })
  source: string;

  @Column({ type: 'uuid', nullable: true })
  clientId?: string;
}
