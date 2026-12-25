import type { SystemSettings } from '../../platform/helpers';

type Member = { id?: string; userId: string; weeklyXp: number };
type Rules = Pick<SystemSettings, 'league' | 'leagueRewards' | 'leaguePromoteReward'>;
export const MAX_TIER = 10;

/**
 * Xếp hạng một bảng đã sắp theo XP giảm dần. Bảng ít người thì chỉ xuống hạng khi vẫn còn
 * vùng giữ hạng, để người học lúc hệ thống ít người không bị phạt oan.
 */
export function rankGroup<T extends Member>(members: T[], tier: number, rules: Rules) {
  const { promoteCount, demoteCount } = rules.league;
  const size = members.length;
  const canDemote = tier > 1 && size > promoteCount + demoteCount;
  return members.map((member, index) => {
    const rank = index + 1;
    let result: 'UP' | 'STAY' | 'DOWN' = 'STAY';
    if (tier < MAX_TIER && rank <= promoteCount && member.weeklyXp > 0) result = 'UP';
    else if (canDemote && rank > size - demoteCount) result = 'DOWN';
    const toTier = tier + (result === 'UP' ? 1 : result === 'DOWN' ? -1 : 0);
    const gems =
      member.weeklyXp > 0
        ? (rules.leagueRewards[index] ?? (result === 'UP' ? rules.leaguePromoteReward : 0))
        : 0;
    return Object.assign({}, member, { rank, result, toTier, gems });
  });
}
