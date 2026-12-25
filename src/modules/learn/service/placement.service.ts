import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { PlacementAttemptEntity, UserCourseEntity } from '~/entities';
import { Exercise, gradeAnswer, shuffleExercise, withoutAnswers } from '../../exercise/core';
import { PlacementAnswerDto } from '../dto';
import { PathService } from './path.service';
import {
  advance,
  confidence,
  initialState,
  isFinished,
  MAX_QUESTIONS,
  PlacementState,
  probeUnit,
} from './placement.rules';
import { AUTO_TYPES, sample, SKILL_OF } from './session.rules';
import { SnapshotService } from './snapshot.service';
import { CourseSnapshot, sectionOf, unitsOf } from './snapshot.types';

const RETRY_DAYS = 14;
const SKILL_NAME: Record<string, string> = {
  VOCABULARY: 'Từ vựng',
  GRAMMAR: 'Ngữ pháp',
  LISTENING: 'Nghe',
  READING: 'Đọc',
  WRITING: 'Viết',
};

@Injectable()
export class PlacementService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly snapshots: SnapshotService,
    private readonly paths: PathService,
  ) {}

  private repo() {
    return this.ds.getRepository(PlacementAttemptEntity);
  }

  private pool(snapshot: CourseSnapshot, unit: number): Exercise[] {
    return unitsOf(snapshot)
      [unit].lessons.flatMap(lesson => lesson.exercises)
      .filter(exercise => AUTO_TYPES.includes(exercise.type));
  }

  private async last(userId: string, courseId: string) {
    return this.repo().findOne({
      where: { userId, courseId, status: 'DONE' },
      order: { finishedAt: 'DESC' },
    });
  }

  private retryAt(attempt?: PlacementAttemptEntity | null): string | undefined {
    if (!attempt) return undefined;
    const at = new Date(attempt.finishedAt.getTime() + RETRY_DAYS * 86400000);
    return at > new Date() ? at.toISOString() : undefined;
  }

  async info(userId: string, courseId: string) {
    const { snapshot } = await this.snapshots.forUser(courseId, userId);
    const last = await this.last(userId, courseId);
    return {
      available: snapshot.course.unitCount > 1,
      minutes: 5,
      lastResult: last?.result,
      lastAttemptId: last?.id,
      retryAt: this.retryAt(last),
    };
  }

  /** Chọn câu kế tiếp ở đơn vị đang dò; hết câu thì lấy ở đơn vị lân cận. */
  private next(snapshot: CourseSnapshot, state: PlacementState): Exercise | null {
    const unit = probeUnit(state);
    const used = new Set(state.asked.map(item => item.id));
    const fresh = this.pool(snapshot, unit).filter(exercise => !used.has(exercise.id));
    const [picked] = sample(fresh, 1);
    if (!picked) return null;
    state.asked.push({ id: picked.id, unit, type: picked.type });
    return shuffleExercise(picked);
  }

  async start(userId: string, courseId: string) {
    const { snapshot } = await this.snapshots.forUser(courseId, userId);
    const retryAt = this.retryAt(await this.last(userId, courseId));
    if (retryAt) {
      throw new BusinessException('Bạn mới làm bài xếp lớp, hãy thử lại sau', -1, {
        code: 'PLACEMENT_WAIT',
        retryAt,
      });
    }
    const state = initialState(snapshot.course.unitCount);
    const exercise = this.next(snapshot, state);
    if (!exercise) throw new BusinessException('Khóa này chưa có bài xếp lớp');
    const row = await this.repo().save(
      this.repo().create({
        userId,
        courseId,
        state: { ...state, current: exercise },
        createdBy: userId,
      }),
    );
    return {
      id: row.id,
      exercise: withoutAnswers(exercise),
      confidence: 0,
      maxQuestions: MAX_QUESTIONS,
    };
  }

  @DefTransaction()
  async answer(userId: string, id: string, dto: PlacementAnswerDto) {
    const row = await this.repo().findOne({
      where: { id, userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!row) throw new NotFoundException('Không tìm thấy bài xếp lớp');
    if (row.status === 'DONE') return { done: true, result: row.result };
    const { current, ...saved } = row.state as PlacementState & { current: Exercise };
    if (current.id !== dto.exerciseId) {
      // Gửi lại câu cũ (mạng chập chờn): trả câu đang chờ, không chấm lại.
      const total = (await this.snapshots.forUser(row.courseId, userId)).snapshot.course.unitCount;
      return {
        done: false,
        exercise: withoutAnswers(current),
        confidence: confidence(saved, total),
      };
    }
    const { snapshot } = await this.snapshots.forUser(row.courseId, userId);
    const unitCount = snapshot.course.unitCount;
    saved.asked[saved.asked.length - 1].correct = gradeAnswer(current, dto.answer).correct;
    let state = advance(saved);
    let exercise: Exercise | null = null;
    while (!isFinished(state)) {
      exercise = this.next(snapshot, state);
      if (exercise) break;
      // Đơn vị hết câu để hỏi: kết luận theo tỷ lệ đúng đang có rồi dò tiếp.
      const unit = probeUnit(state);
      const here = state.asked.filter(item => item.unit === unit);
      const right = here.filter(item => item.correct).length;
      state = right * 2 > here.length ? { ...state, low: unit + 1 } : { ...state, high: unit };
      if (state.low === state.high && unit === state.low) break;
    }
    if (exercise) {
      row.state = { ...state, current: exercise };
      await this.repo().save(row);
      return {
        done: false,
        exercise: withoutAnswers(exercise),
        confidence: confidence(state, unitCount),
      };
    }
    row.state = state;
    row.status = 'DONE';
    row.finishedAt = new Date();
    row.result = this.result(snapshot, state);
    await this.repo().save(row);
    return { done: true, result: row.result };
  }

  private result(snapshot: CourseSnapshot, state: PlacementState) {
    const units = unitsOf(snapshot);
    const index = Math.min(state.low, units.length - 1);
    const unit = units[index];
    const section = sectionOf(snapshot, unit.id);
    const skills = new Map<string, { right: number; total: number }>();
    for (const item of state.asked.filter(entry => entry.correct !== undefined)) {
      const code = SKILL_OF[item.type];
      const skill = skills.get(code) || { right: 0, total: 0 };
      skill.total++;
      if (item.correct) skill.right++;
      skills.set(code, skill);
    }
    const names = (test: (rate: number) => boolean) =>
      [...skills.entries()]
        .filter(([, skill]) => skill.total >= 2 && test(skill.right / skill.total))
        .map(([code]) => SKILL_NAME[code])
        .filter(Boolean);
    const answered = state.asked.filter(item => item.correct !== undefined);
    return {
      levelCode: section.levelCode,
      unit: { id: unit.id, order: unit.order, title: unit.title },
      sectionTitle: section.title,
      answered: answered.length,
      correct: answered.filter(item => item.correct).length,
      skippedUnits: index,
      strengths: names(rate => rate >= 0.75),
      weaknesses: names(rate => rate < 0.5),
    };
  }

  @DefTransaction()
  async accept(user: UserDto, id: string, startFrom: string) {
    const row = await this.repo().findOneBy({ id, userId: user.id, status: 'DONE' });
    if (!row) throw new NotFoundException('Không tìm thấy kết quả xếp lớp');
    await this.paths.enroll(user, { courseId: row.courseId });
    await this.ds
      .getRepository(UserCourseEntity)
      .update(
        { userId: user.id, courseId: row.courseId },
        { placementLevel: row.result.levelCode },
      );
    if (startFrom === 'RESULT') {
      const { snapshot } = await this.snapshots.forUser(row.courseId, user.id);
      await this.paths.skipBefore(user.id, row.courseId, snapshot, row.result.unit.id);
    }
    return this.paths.activate(user, row.courseId);
  }
}
