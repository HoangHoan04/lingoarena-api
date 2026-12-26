import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  CourseEnrollmentRepo,
  CourseRepo,
  ExamTypeRepo,
  CourseReviewRepo,
  CourseSectionRepo,
  LessonBlockRepo,
  LessonProgressRepo,
  LessonRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { CourseAccessService, CourseService, LessonQuestionService } from './service';

@ChildModule({
  providers: [CourseAccessService, CourseService, LessonQuestionService],
  controllers: [],
  imports: [
    TypeOrmExModule.forCustomRepository([
      CourseRepo,
      ExamTypeRepo,
      CourseSectionRepo,
      LessonRepo,
      LessonBlockRepo,
      CourseEnrollmentRepo,
      CourseReviewRepo,
      LessonProgressRepo,
    ]),
    ActionLogModule,
  ],
  exports: [CourseAccessService, CourseService, LessonQuestionService],
})
export class CourseModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
