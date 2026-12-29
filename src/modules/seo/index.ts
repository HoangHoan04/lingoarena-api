import { ChildModule } from '~/common/core/decorator';
import { SeoService } from './service';

@ChildModule({ providers: [SeoService], exports: [SeoService] })
export class SeoModule {}
