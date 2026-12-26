import { Global } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { EmailModule } from '../email';
import * as services from './service';

const providers = [
  services.BadgeService,
  services.EngagementService,
  services.FriendService,
  services.GameService,
  services.LeagueService,
  services.PeopleService,
  services.QuestService,
  services.ReminderService,
  services.ShopService,
  services.WalletService,
];

/** Động lực học: XP, chuỗi ngày, giải đấu, nhiệm vụ, cửa hàng, bạn bè. */
@Global()
@ChildModule({ imports: [EmailModule], providers, exports: providers })
export class EngagementModule {}
