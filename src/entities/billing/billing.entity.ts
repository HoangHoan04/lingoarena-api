import { Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

export type PlanLimits = {
  aiExplainPerDay: number | null;
  aiChatPerDay: number | null;
  pronunciationPerDay: number | null;
  mockExamsPerMonth: number | null;
  ads: boolean;
  offline: boolean;
  detailedReport: boolean;
};

/** Giá để trống (null) nghĩa là chủ dự án chưa đặt: khi đó gói không bán được. */
@Entity('billing_plans')
@Index('uq_billing_plans_code', ['code'], { unique: true })
export class BillingPlanEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 20 })
  code: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  tagline?: string;

  @Column({ type: 'int', nullable: true })
  priceMonth?: number;

  @Column({ type: 'int', nullable: true })
  priceYear?: number;

  @Column({ type: 'int', nullable: true })
  yearDiscountPercent?: number;

  @Column({ type: 'timestamptz', nullable: true })
  effectiveFrom?: Date;

  /** null trong từng mục = không giới hạn. */
  @Column({ type: 'jsonb' })
  limits: PlanLimits;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;
}

@Entity('billing_orders')
@Index('uq_billing_orders_code', ['code'], { unique: true })
@Index('idx_billing_orders_user', ['userId', 'createdAt'])
@Index('idx_billing_orders_status', ['status', 'createdAt'])
export class BillingOrderEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 20 })
  code: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 20 })
  planCode: string;

  @Column({ type: 'int' })
  months: number;

  @Column({ type: 'int' })
  amount: number;

  /** PENDING | REVIEW | PAID | EXPIRED | REFUNDED | CANCELLED */
  @Column({ type: 'varchar', length: 20, default: 'PENDING' })
  status: string;

  @Column({ type: 'text', nullable: true })
  reason?: string;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  paidAt?: Date;

  @Column({ type: 'timestamptz', nullable: true })
  validUntil?: Date;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  timeline: { at: string; text: string }[];
}

@Entity('bank_transactions')
@Index('uq_bank_transactions_external', ['externalId'], { unique: true })
@Index('idx_bank_transactions_order', ['orderId'])
export class BankTransactionEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 100 })
  externalId: string;

  @Column({ type: 'int' })
  amount: number;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'timestamptz' })
  transferredAt: Date;

  @Column({ type: 'uuid', nullable: true })
  orderId?: string;

  @Column({ type: 'jsonb' })
  raw: Record<string, any>;
}

@Entity('entitlements')
@Index('idx_entitlements_user', ['userId', 'endsAt'])
export class EntitlementEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 20 })
  planCode: string;

  @Column({ type: 'timestamptz' })
  startsAt: Date;

  @Column({ type: 'timestamptz' })
  endsAt: Date;

  /** ORDER | GRANT */
  @Column({ type: 'varchar', length: 20 })
  source: string;

  @Column({ type: 'uuid', nullable: true })
  orderId?: string;

  @Column({ type: 'text', nullable: true })
  reason?: string;
}

@Entity('usage_counters')
@Index('uq_usage_counters_period', ['userId', 'metric', 'periodKey'], { unique: true })
export class UsageCounterEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 30 })
  metric: string;

  @Column({ type: 'varchar', length: 10 })
  periodKey: string;

  @Column({ type: 'int', default: 0 })
  used: number;
}
