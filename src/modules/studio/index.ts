import { ChildModule } from '~/common/core/decorator';
import { AiModule } from '../ai';
import { LearnModule } from '../learn';
import { LexiconModule } from '../lexicon';
import { UploadFileModule } from '../upload-file';
import {
  AiDraftService,
  BulkDraftService,
  CourseBuilderService,
  LibraryService,
  PublishService,
  ReviewService,
} from './service';

const providers = [
  AiDraftService,
  BulkDraftService,
  CourseBuilderService,
  LibraryService,
  PublishService,
  ReviewService,
];

/** Trình soạn khóa học: soạn, sinh nháp, duyệt, xuất bản. */
@ChildModule({
  imports: [AiModule, LearnModule, LexiconModule, UploadFileModule],
  providers,
  exports: providers,
})
export class StudioModule {}
