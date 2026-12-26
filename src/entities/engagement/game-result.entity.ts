import { Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

/** Kết quả một ván trò chơi từ vựng. `clientId` do máy khách sinh để gửi lại không tính hai lần. */
@Entity('game_results')
@Index('uq_game_results_client', ['userId', 'clientId'], { unique: true })
@Index('idx_game_results_best', ['userId', 'gameId', 'score'])
export class GameResultEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  clientId: string;

  @Column({ type: 'varchar', length: 50 })
  gameId: string;

  @Column({ type: 'int' })
  score: number;

  @Column({ type: 'int' })
  correct: number;

  @Column({ type: 'int' })
  total: number;

  @Column({ type: 'int' })
  durationSeconds: number;

  @Column({ type: 'int', default: 0 })
  xp: number;
}
