import { ChildModule } from '~/common/core/decorator';
import { BillingService } from './service';

@ChildModule({ providers: [BillingService], exports: [BillingService] })
export class BillingModule {}
