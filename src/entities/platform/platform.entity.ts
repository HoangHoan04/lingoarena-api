import { Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

@Entity('feature_flags')
@Index('uq_feature_flags_key', ['key'], { unique: true })
export class FeatureFlagEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 50 })
  key: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'boolean', default: false })
  isEnabled: boolean;

  /** ALL | PERCENT | INTERNAL | GROUP | NONE */
  @Column({ type: 'varchar', length: 20, default: 'ALL' })
  audience: string;

  @Column({ type: 'int', default: 100 })
  percent: number;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  allowEmails: string[];

  @Column({ type: 'timestamptz', nullable: true })
  endsAt?: Date;
}

@Entity('system_settings')
@Index('uq_system_settings_key', ['key'], { unique: true })
export class SystemSettingEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 50 })
  key: string;

  @Column({ type: 'jsonb' })
  value: Record<string, any>;
}

@Entity('user_settings')
@Index('uq_user_settings_user', ['userId'], { unique: true })
export class UserSettingEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  data: Record<string, any>;
}

@Entity('product_events')
@Index('idx_product_events_name', ['name', 'createdAt'])
export class ProductEventEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 50 })
  name: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  anonId?: string;

  @Column({ type: 'uuid', nullable: true })
  userId?: string;

  @Column({ type: 'jsonb', nullable: true })
  props?: Record<string, any>;
}

@Entity('push_subscriptions')
@Index('uq_push_subscriptions_endpoint', ['endpoint'], { unique: true })
@Index('idx_push_subscriptions_user', ['userId'])
export class PushSubscriptionEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'text' })
  endpoint: string;

  @Column({ type: 'jsonb', nullable: true })
  keys?: Record<string, string>;
}

@Entity('classroom_announcements')
@Index('idx_classroom_announcements_class', ['classroomId', 'createdAt'])
export class ClassroomAnnouncementEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  classroomId: string;

  @Column({ type: 'uuid' })
  authorUserId: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text' })
  content: string;
}
