import { ChildModule } from '~/common/core/decorator';
import { EmailModule } from '../email';
import { LearnModule } from '../learn';
import { AiService, ExerciseAiService, PronunciationService, WritingService } from './service';

const providers = [AiService, ExerciseAiService, PronunciationService, WritingService];

/** AI giải thích, chấm phát âm và chấm viết. */
@ChildModule({ imports: [EmailModule, LearnModule], providers, exports: providers })
export class AiModule {}
