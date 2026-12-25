import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In, IsNull } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { UserDto } from '~/dto';
import { LessonQuestionEntity } from '~/entities';
import { PeopleService } from '../../engagement/service';
import { PlatformService } from '../../platform/service';
import { LessonQuestionDto } from '../dto';
import { CourseService } from './course.service';

/** Hỏi đáp dưới bài học. Ai mở được bài thì xem và hỏi được. */
@Injectable()
export class LessonQuestionService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly courses: CourseService,
    private readonly people: PeopleService,
    private readonly platform: PlatformService,
  ) {}

  private repo() {
    return this.ds.getRepository(LessonQuestionEntity);
  }

  async list(lessonId: string, user: UserDto) {
    await this.courses.userLesson(lessonId, user.id);
    const questions = await this.repo().find({
      where: { lessonId, parentId: IsNull(), isDeleted: false },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    const replies = await this.repo().find({
      where: { parentId: In(questions.map(row => row.id)), isDeleted: false },
      order: { createdAt: 'ASC' },
    });
    const people = await this.people.map([...questions, ...replies].map(row => row.userId));
    const view = (row: LessonQuestionEntity) => ({
      id: row.id,
      person: people.get(row.userId) || { userId: row.userId, name: 'Người học' },
      content: row.content,
      createdAt: row.createdAt,
      isMine: row.userId === user.id,
    });
    return questions.map(row => ({
      ...view(row),
      replies: replies.filter(item => item.parentId === row.id).map(view),
    }));
  }

  async create(lessonId: string, dto: LessonQuestionDto, user: UserDto) {
    const { data: lesson } = await this.courses.userLesson(lessonId, user.id);
    const parent = dto.parentId
      ? await this.repo().findOneBy({
          id: dto.parentId,
          lessonId,
          parentId: IsNull(),
          isDeleted: false,
        })
      : null;
    if (dto.parentId && !parent) throw new NotFoundException('Không tìm thấy câu hỏi');
    await this.repo().save(
      this.repo().create({
        lessonId,
        userId: user.id,
        parentId: parent?.id,
        content: dto.content.trim(),
        createdBy: user.id,
      }),
    );
    if (parent && parent.userId !== user.id) {
      const { name } = await this.people.one(user.id);
      const { course } = (lesson as any).courseSection;
      await this.platform.notify(
        parent.userId,
        'lesson_reply',
        `${name} đã trả lời câu hỏi của bạn`,
        dto.content.trim().slice(0, 200),
        `/courses/${course.slug}`,
      );
    }
    return this.list(lessonId, user);
  }

  /** Người viết hoặc quản trị viên xóa được; xóa câu hỏi thì các câu trả lời cũng ẩn theo. */
  async remove(id: string, user: UserDto) {
    const result = await this.repo().update(
      { id, isDeleted: false, ...(user.isAdmin ? {} : { userId: user.id }) },
      { isDeleted: true, deletedAt: new Date(), deletedBy: user.id },
    );
    if (!result.affected) throw new NotFoundException('Không tìm thấy câu hỏi');
    return { id };
  }
}
