import { ChildModule } from '~/common/core/decorator';
import { LexiconService } from './service';

@ChildModule({ providers: [LexiconService], exports: [LexiconService] })
export class LexiconModule {}
