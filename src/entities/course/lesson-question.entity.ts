import { Column, Entity, Index } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';

/** Bảng `lesson_questions` — hỏi đáp dưới bài học. Câu trả lời có `parentId`, chỉ một cấp. */
@Entity('lesson_questions')
@Index('idx_lesson_questions_lesson', ['lessonId', 'parentId'])
export class LessonQuestionEntity extends PrimaryBaseEntity {
  @Column({ type: 'uuid' })
  lessonId: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid', nullable: true })
  parentId?: string;

  @Column({ type: 'text' })
  content: string;
}
