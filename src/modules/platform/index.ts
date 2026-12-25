import { Global } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { ActionLogModule } from '../action-log';
import {
  AiUsageService,
  AuditService,
  JobLockService,
  PlatformService,
  PushService,
  QuotaService,
} from './service';

const providers = [
  AiUsageService,
  AuditService,
  PlatformService,
  PushService,
  QuotaService,
  JobLockService,
];

/** Phần nền 2.0 dùng ở mọi module nên khai báo toàn cục. */
@Global()
@ChildModule({
  imports: [ActionLogModule],
  providers,
  exports: providers,
})
export class PlatformModule {}
