import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { PlatformService } from '../../platform/service';
import { EngagementService } from './engagement.service';
import { WalletService } from './wallet.service';

const BOOST_MINUTES = 15;
export const AVATAR_FRAMES = ['navy', 'gold', 'plum', 'jade', 'ruby', 'sapphire', 'pearl', 'onyx'];
export const APP_ICONS = ['navy', 'gold', 'plum', 'jade', 'light', 'dark'];
const VARIANTS: Record<string, string[]> = { AVATAR_FRAME: AVATAR_FRAMES, APP_ICON: APP_ICONS };
const EQUIP_KEY: Record<string, 'avatarFrame' | 'appIcon'> = {
  AVATAR_FRAME: 'avatarFrame',
  APP_ICON: 'appIcon',
};

@Injectable()
export class ShopService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
    private readonly wallet: WalletService,
    private readonly engagement: EngagementService,
  ) {}

  async view(userId: string) {
    const stats = await this.engagement.syncStreak(userId);
    const profile = await this.wallet.ensure(userId);
    const settings = await this.platform.settings();
    const boosting = profile.boostUntil && profile.boostUntil > new Date();
    const base = [
      {
        code: 'STREAK_FREEZE',
        title: 'Đóng băng chuỗi',
        description: 'Giữ chuỗi ngày học khi bạn nghỉ một ngày',
        price: settings.shop.streakFreeze,
        owned: stats.freezeCredits,
        max: settings.maxStreakFreezes,
        blocked: stats.freezeCredits >= settings.maxStreakFreezes,
      },
      {
        code: 'XP_BOOST',
        title: `Nhân đôi XP ${BOOST_MINUTES} phút`,
        description: 'Mọi XP kiếm được trong thời gian này được nhân đôi',
        price: settings.shop.xpBoost,
        owned: boosting ? 1 : 0,
        max: 1,
        blocked: Boolean(boosting),
      },
      ...[
        { code: 'AVATAR_FRAME', title: 'Khung ảnh đại diện', price: settings.shop.avatarFrame },
        { code: 'APP_ICON', title: 'Biểu tượng ứng dụng', price: settings.shop.appIcon },
      ].map(item => {
        const owned = (profile.owned[item.code] || []).length;
        return {
          ...item,
          description: 'Mua một lần, dùng mãi',
          owned,
          max: VARIANTS[item.code].length,
          blocked: owned >= VARIANTS[item.code].length,
          variants: VARIANTS[item.code],
          ownedVariants: profile.owned[item.code] || [],
        };
      }),
    ];
    return {
      gems: profile.gems,
      items: base.map(({ blocked, ...item }) => ({
        ...item,
        canBuy: !blocked && profile.gems >= item.price,
        missingGems: Math.max(0, item.price - profile.gems),
      })),
      boostUntil: boosting ? profile.boostUntil : undefined,
      equipped: profile.equipped,
      earn: [
        { title: 'Nhiệm vụ hằng ngày', detail: 'Nhận đá quý khi hoàn thành từng nhiệm vụ' },
        { title: 'Hoàn thành đơn vị', detail: '10 đá quý mỗi đơn vị' },
        { title: 'Giải đấu tuần', detail: `Tới ${settings.leagueRewards[0]} đá quý cho hạng nhất` },
        { title: 'Mốc chuỗi ngày', detail: 'Nhận đá quý khi đạt các mốc chuỗi' },
      ],
    };
  }

  @DefTransaction()
  async buy(userId: string, code: string, variant?: string) {
    const shop = await this.view(userId);
    const item = shop.items.find(entry => entry.code === code);
    if (!item) throw new BusinessException('Món này không có trong cửa hàng');
    // Trừ đá trước: câu lệnh này khóa ví nên hai lần bấm liên tiếp không mua trùng.
    await this.wallet.add(userId, -item.price, 'SHOP');
    const [profile] = await this.ds.query(
      'SELECT owned, "boostUntil" FROM user_engagements WHERE "userId" = $1',
      [userId],
    );
    if (code === 'STREAK_FREEZE') {
      const [, count] = await this.ds.query(
        `UPDATE user_gamification_stats SET "freezeCredits" = "freezeCredits" + 1
         WHERE "userId" = $1 AND "isDeleted" = false AND "freezeCredits" < $2`,
        [userId, item.max],
      );
      if (!count) throw new BusinessException(`Bạn chỉ giữ được tối đa ${item.max} lượt đóng băng`);
    } else if (code === 'XP_BOOST') {
      if (profile.boostUntil && new Date(profile.boostUntil) > new Date()) {
        throw new BusinessException('Bạn đang được nhân đôi XP');
      }
      await this.ds.query(
        `UPDATE user_engagements SET "boostUntil" = now() + $2::interval WHERE "userId" = $1`,
        [userId, `${BOOST_MINUTES} minutes`],
      );
    } else {
      if (!VARIANTS[code].includes(variant)) throw new BusinessException('Hãy chọn một mẫu');
      const owned: string[] = profile.owned[code] || [];
      if (owned.includes(variant)) throw new BusinessException('Bạn đã có mẫu này');
      await this.ds.query(
        `UPDATE user_engagements SET owned = owned || $2::jsonb, equipped = equipped || $3::jsonb
         WHERE "userId" = $1`,
        [
          userId,
          JSON.stringify({ [code]: [...owned, variant] }),
          JSON.stringify({ [EQUIP_KEY[code]]: variant }),
        ],
      );
    }
    return this.view(userId);
  }

  async equip(userId: string, code: string, variant?: string | null) {
    const key = EQUIP_KEY[code];
    if (!key) throw new BusinessException('Món này không dùng được theo cách đó');
    const profile = await this.wallet.ensure(userId);
    if (variant && !(profile.owned[code] || []).includes(variant)) {
      throw new BusinessException('Bạn chưa có mẫu này');
    }
    await this.ds.query('UPDATE user_engagements SET equipped = $2::jsonb WHERE "userId" = $1', [
      userId,
      JSON.stringify({ ...profile.equipped, [key]: variant || undefined }),
    ]);
    return this.view(userId);
  }
}
