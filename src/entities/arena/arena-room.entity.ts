import { Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

/** Bảng `arena_rooms` — phòng riêng vào bằng mã 6 số, bắt đầu thì sinh ra một trận giao hữu. */
@Entity('arena_rooms')
@Index('uq_arena_rooms_code_alive', ['code'], { unique: true, where: '"isDeleted" = false' })
export class ArenaRoomEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 6 })
  code: string;

  @Column({ type: 'uuid' })
  examStructureId: string;

  @Column({ type: 'uuid' })
  hostUserId: string;

  @Column({ type: 'uuid', nullable: true })
  guestUserId?: string;

  @Column({ type: 'uuid', nullable: true })
  matchId?: string;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;
}
