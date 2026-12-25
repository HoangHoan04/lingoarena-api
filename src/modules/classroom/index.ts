import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  AssignmentRepo,
  AssignmentSubmissionRepo,
  ClassroomMemberRepo,
  ClassroomRepo,
  MediaAttachmentRepo,
  RoleRepo,
  UserRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { AiModule } from '../ai';
import { AssessmentModule } from '../assessment';
import { NotificationModule } from '../notification';
import { UploadFileModule } from '../upload-file';
import { ClassroomService, TeachService } from './service';

@ChildModule({
  providers: [ClassroomService, TeachService],
  controllers: [],
  imports: [
    TypeOrmExModule.forCustomRepository([
      ClassroomRepo,
      ClassroomMemberRepo,
      AssignmentRepo,
      AssignmentSubmissionRepo,
      RoleRepo,
      UserRepo,
      MediaAttachmentRepo,
    ]),
    ActionLogModule,
    AiModule,
    AssessmentModule,
    NotificationModule,
    UploadFileModule,
  ],
  exports: [ClassroomService, TeachService],
})
export class ClassroomModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
