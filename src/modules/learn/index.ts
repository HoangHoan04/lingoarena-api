import { ChildModule } from '~/common/core/decorator';
import { LexiconModule } from '../lexicon';
import { MemoryModule } from '../memory';
import {
  PathService,
  PlacementService,
  SessionService,
  SnapshotService,
  StoryService,
} from './service';

const providers = [PathService, PlacementService, SessionService, SnapshotService, StoryService];

/** Khóa học, đường học, phiên học, xếp lớp và truyện của 2.0. */
@ChildModule({ imports: [LexiconModule, MemoryModule], providers, exports: providers })
export class LearnModule {}
