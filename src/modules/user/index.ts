import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { AccountModule } from '../account';
import { UserAccountController } from '../account/controllers/user-account.controller';
import { AiModule } from '../ai';
import { UserAiController } from '../ai/controllers/user-ai.controller';
import { UserAssistantController } from '../ai/controllers/user-assistant.controller';
import { ArenaModule } from '../arena';
import { UserArenaController } from '../arena/controllers/user-arena.controller';
import { AssessmentModule } from '../assessment';
import { UserAssessmentController } from '../assessment/controllers/user-assessment.controller';
import { AuthModule } from '../auth';
import { UserAuthController } from '../auth/controllers/user-auth.controller';
import { BillingModule } from '../billing';
import { UserBillingController } from '../billing/controllers/user-billing.controller';
import { ClassroomModule } from '../classroom';
import { UserClassroomController } from '../classroom/controllers/user-classroom.controller';
import { PREFIX_MODULE } from '../config-module';
import { ConversationModule } from '../conversation';
import { UserConversationController } from '../conversation/controllers/user-conversation.controller';
import { CourseModule } from '../course';
import { UserCourseController } from '../course/controllers/user-course.controller';
import { UserEngagementController } from '../engagement/controllers/user-engagement.controller';
import { ExamModule } from '../exam';
import { UserExamController } from '../exam/controllers/user-exam.controller';
import { GamificationModule } from '../gamification';
import { UserGamificationController } from '../gamification/controllers/user-gamification.controller';
import { GrammarModule } from '../grammar';
import { UserGrammarController } from '../grammar/controllers/user-grammar.controller';
import { LeaderboardModule } from '../leaderboard';
import { UserLeaderboardController } from '../leaderboard/controllers/user-leaderboard.controller';
import { LearnModule } from '../learn';
import { UserLearnController } from '../learn/controllers/user-learn.controller';
import { LearningModule } from '../learning';
import { UserLearningController } from '../learning/controllers/user-learning.controller';
import { LexiconModule } from '../lexicon';
import { UserLexiconController } from '../lexicon/controllers/user-lexicon.controller';
import { SeoModule } from '../seo';
import { UserSeoController } from '../seo/controllers';
import { MediaModule } from '../media';
import { UserMediaController } from '../media/controllers/user-media.controller';
import { MemoryModule } from '../memory';
import { UserReviewController } from '../memory/controllers/user-review.controller';
import { NotificationModule } from '../notification';
import { UserNotificationController } from '../notification/controllers/user-notification.controller';
import { NotifyModule } from '../notify';
import { OrganizationModule } from '../organization';
import { UserOrganizationController } from '../organization/controllers/user-organization.controller';
import { QuestionModule } from '../question';
import { UserQuestionController } from '../question/controllers/user-question.controller';
import { SupportModule } from '../support';
import { UserSupportController } from '../support/controllers/user-support.controller';
import { TranslateModule } from '../translate';
import { UserTranslateController } from '../translate/controllers/user-translate.controller';
import { VietQrModule } from '../vietQr';
import { VocabularyModule } from '../vocabulary';
import { UserVocabularyController } from '../vocabulary/controllers/user-vocabulary.controller';
import { ZaloModule } from '../zalo';

@ChildModule({
  prefix: PREFIX_MODULE.user,
  controllers: [
    // Phần 2.0 đứng trước để đường dẫn cố định không bị `:id` của v1 nuốt.
    UserAccountController,
    UserEngagementController,
    UserLexiconController,
    UserSeoController,
    UserReviewController,
    UserLearnController,
    UserAiController,
    UserAssistantController,
    UserBillingController,
    UserAuthController,
    UserExamController,
    UserCourseController,
    UserQuestionController,
    UserTranslateController,
    UserAssessmentController,
    UserVocabularyController,
    UserGrammarController,
    UserConversationController,
    UserClassroomController,
    UserNotificationController,
    UserOrganizationController,
    UserSupportController,
    UserMediaController,
    UserGamificationController,
    UserArenaController,
    UserLeaderboardController,
    UserLearningController,
  ],
  imports: [
    AccountModule,
    AiModule,
    BillingModule,
    LearnModule,
    LexiconModule,
    SeoModule,
    MemoryModule,
    AuthModule,
    ZaloModule,
    NotifyModule,
    VietQrModule,
    ExamModule,
    CourseModule,
    QuestionModule,
    TranslateModule,
    AssessmentModule,
    VocabularyModule,
    GrammarModule,
    LearningModule,
    ConversationModule,
    ClassroomModule,
    NotificationModule,
    OrganizationModule,
    SupportModule,
    MediaModule,
    GamificationModule,
    ArenaModule,
    LeaderboardModule,
  ],
  exports: [],
})
export class UserModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {}
}
