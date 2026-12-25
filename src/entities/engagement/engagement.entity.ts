import { Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

/** Ví đá quý, giải đấu và đồ đã mua. Chuỗi ngày và XP vẫn ở `user_gamification_stats`. */
@Entity('user_engagements')
@Index('uq_user_engagements_user', ['userId'], { unique: true })
@Index('uq_user_engagements_friend_code', ['friendCode'], { unique: true })
export class UserEngagementEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'int', default: 0 })
  gems: number;

  @Column({ type: 'timestamptz', nullable: true })
  boostUntil?: Date;

  @Column({ type: 'int', default: 1 })
  leagueTier: number;

  @Column({ type: 'varchar', length: 12 })
  friendCode: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  owned: Record<string, string[]>;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  equipped: { avatarFrame?: string; appIcon?: string };

  /** Chuỗi vừa mất, còn chờ người học xem. */
  @Column({ type: 'jsonb', nullable: true })
  streakLost?: { previous: number; at: string };

  @Column({ type: 'int', default: 0 })
  lastMilestone: number;
}

@Entity('wallet_transactions')
@Index('idx_wallet_transactions_user', ['userId', 'createdAt'])
@Index('uq_wallet_transactions_ref', ['userId', 'reason', 'refId'], {
  unique: true,
  where: '"refId" IS NOT NULL',
})
export class WalletTransactionEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'int' })
  amount: number;

  @Column({ type: 'int' })
  balanceAfter: number;

  @Column({ type: 'varchar', length: 30 })
  reason: string;

  /** Khóa chống cộng hai lần, ví dụ `<tuần>:<hạng>`. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  refId?: string;
}

@Entity('league_groups')
@Index('uq_league_groups_no', ['weekStart', 'tier', 'groupNo'], { unique: true })
export class LeagueGroupEntity extends PrimaryBaseEntity {
  @Column({ type: 'date' })
  weekStart: string;

  @Column({ type: 'int' })
  tier: number;

  @Column({ type: 'int' })
  groupNo: number;

  @Column({ type: 'int', default: 0 })
  memberCount: number;

  /** OPEN | CLOSED */
  @Column({ type: 'varchar', length: 20, default: 'OPEN' })
  status: string;
}

@Entity('league_members')
@Index('uq_league_members_week', ['userId', 'weekStart'], { unique: true })
@Index('idx_league_members_group', ['groupId', 'weeklyXp'])
export class LeagueMemberEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  groupId: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'date' })
  weekStart: string;

  @Column({ type: 'int' })
  tier: number;

  @Column({ type: 'int', default: 0 })
  weeklyXp: number;

  /** Lúc đạt mức XP hiện tại; bằng XP thì ai đạt trước đứng trên. */
  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  reachedAt: Date;

  @Column({ type: 'int', nullable: true })
  rank?: number;

  /** UP | STAY | DOWN */
  @Column({ type: 'varchar', length: 10, nullable: true })
  result?: string;

  @Column({ type: 'int', nullable: true })
  toTier?: number;

  @Column({ type: 'int', default: 0 })
  gems: number;

  @Column({ type: 'timestamptz', nullable: true })
  seenAt?: Date;
}

@Entity('quests')
@Index('uq_quests_code_alive', ['code'], { unique: true, where: '"isDeleted" = false' })
export class QuestEntity extends PrimaryBaseEntity {
  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  titleEn?: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  /** DAILY | MONTHLY | FRIEND */
  @Column({ type: 'varchar', length: 20 })
  period: string;

  @Column({ type: 'varchar', length: 30 })
  metric: string;

  @Column({ type: 'int' })
  targetCount: number;

  @Column({ type: 'int', default: 0 })
  rewardGems: number;

  /** ALL | HAS_DUE | ZH | EN */
  @Column({ type: 'varchar', length: 20, default: 'ALL' })
  audience: string;

  @Column({ type: 'date', nullable: true })
  activeFrom?: string;

  @Column({ type: 'date', nullable: true })
  activeTo?: string;
}

@Entity('user_quests')
@Index('uq_user_quests_period', ['userId', 'questId', 'periodKey'], { unique: true })
@Index('idx_user_quests_pair', ['pairId'])
export class UserQuestEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  questId: string;

  @Column({ type: 'varchar', length: 60 })
  periodKey: string;

  @Column({ type: 'int', default: 0 })
  progress: number;

  /** ACTIVE | COMPLETED | CLAIMED | INVITED | DECLINED */
  @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
  status: string;

  @Column({ type: 'timestamptz' })
  endsAt: Date;

  @Column({ type: 'uuid', nullable: true })
  pairId?: string;

  @Column({ type: 'uuid', nullable: true })
  partnerUserId?: string;

  /** Người gửi lời mời (nhiệm vụ đôi). */
  @Column({ type: 'uuid', nullable: true })
  invitedByUserId?: string;

  @Column({ type: 'timestamptz', nullable: true })
  inviteExpiresAt?: Date;
}

@Entity('friendships')
@Index('uq_friendships_pair', ['requesterId', 'addresseeId'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Index('idx_friendships_addressee', ['addresseeId', 'status'])
export class FriendshipEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  requesterId: string;

  @Column({ type: 'uuid' })
  addresseeId: string;

  /** PENDING | ACCEPTED */
  @Column({ type: 'varchar', length: 20, default: 'PENDING' })
  status: string;
}

@Entity('friend_activities')
@Index('idx_friend_activities_user', ['userId', 'createdAt'])
export class FriendActivityEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  /** UNIT_COMPLETED | STREAK | BADGE | LEAGUE_UP */
  @Column({ type: 'varchar', length: 30 })
  type: string;

  @Column({ type: 'jsonb' })
  data: Record<string, any>;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  cheeredBy: string[];
}
