import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { BillingModule } from '../billing';
import { BankWebhookController } from '../billing/controllers/bank-webhook.controller';
import { PREFIX_MODULE } from '../config-module';

@ChildModule({
  prefix: PREFIX_MODULE.webhook,
  controllers: [BankWebhookController],
  imports: [BillingModule],
  exports: [],
})
export class WebhookModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {}
}
