import { ChildModule } from '~/common/core/decorator';
import { LexiconModule } from '../lexicon';
import { MemoryService } from './service';

@ChildModule({ imports: [LexiconModule], providers: [MemoryService], exports: [MemoryService] })
export class MemoryModule {}
