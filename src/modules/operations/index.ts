import { ChildModule } from '~/common/core/decorator';
import { AccountModule } from '../account';
import { AiModule } from '../ai';
import { ArenaModule } from '../arena';
import { AuthModule } from '../auth';
import { BillingModule } from '../billing';
import { CacheCustomModule } from '../cache';
import * as services from './service';

const providers = [
  services.AdminUserService,
  services.AiAdminService,
  services.AnalyticsService,
  services.LeagueAdminService,
  services.SystemService,
];

/** Vận hành 2.0: người dùng, chi phí AI, giải đấu, cấu hình, số liệu. */
@ChildModule({
  imports: [AccountModule, AiModule, ArenaModule, AuthModule, BillingModule, CacheCustomModule],
  providers,
  exports: [...providers, AiModule, ArenaModule],
})
export class OperationsModule {}
