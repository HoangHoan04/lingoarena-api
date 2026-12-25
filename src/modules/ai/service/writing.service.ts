import { HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, MoreThan } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { ApiException, BusinessException } from '~/common/systems/exceptions';
import { PaginationDto } from '~/dto';
import { RubricEntity, WritingSubmissionEntity } from '~/entities';
import { hasHan } from '../../exercise/core';
import { JobLockService, PlatformService } from '../../platform/service';
import { CreateWritingDto } from '../dto';
import { AiService, LANGUAGE_NAME } from './ai.service';
import { Criterion, readWritingResult, WritingResult } from './writing.rules';

const DEFAULT_CRITERIA: Criterion[] = [
  { code: 'TASK', name: 'Đúng yêu cầu đề' },
  { code: 'COHERENCE', name: 'Bố cục và liên kết' },
  { code: 'VOCABULARY', name: 'Từ vựng' },
  { code: 'GRAMMAR', name: 'Ngữ pháp' },
];
const DAILY_LIMIT = Number(process.env.WRITING_DAILY_LIMIT || 10);

/** Tiếng Trung đếm chữ, tiếng khác đếm từ. */
export function countWords(text: string, language: string): number {
  if (language === 'zh-Hans') return [...text].filter(char => hasHan(char)).length;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

@Injectable()
export class WritingService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly ai: AiService,
    private readonly platform: PlatformService,
    private readonly locks: JobLockService,
  ) {}

  private repo() {
    return this.ds.getRepository(WritingSubmissionEntity);
  }

  view(row: WritingSubmissionEntity) {
    return {
      id: row.id,
      status: row.status,
      language: row.language,
      promptTitle: row.promptTitle,
      promptText: row.promptText,
      examCode: row.examCode || undefined,
      taskType: row.taskType || undefined,
      content: row.content,
      wordCount: row.wordCount,
      minWords: row.minWords || undefined,
      createdAt: row.createdAt,
      result: row.result || undefined,
      disputed: Boolean(row.disputeNote),
    };
  }

  async create(userId: string, dto: CreateWritingDto) {
    const recent = await this.repo().countBy({
      userId,
      createdAt: MoreThan(new Date(Date.now() - 86400000)),
    });
    if (recent >= DAILY_LIMIT) {
      throw new ApiException(
        `Mỗi ngày nộp tối đa ${DAILY_LIMIT} bài viết`,
        HttpStatus.TOO_MANY_REQUESTS,
        { code: 'WRITING_LIMIT' },
      );
    }
    const row = await this.repo().save(
      this.repo().create({
        ...dto,
        userId,
        wordCount: countWords(dto.content, dto.language),
        createdBy: userId,
      }),
    );
    void this.grade(row.id);
    return this.view(row);
  }

  private async owned(userId: string, id: string) {
    const row = await this.repo().findOneBy({ id, userId });
    if (!row) throw new NotFoundException('Không tìm thấy bài viết');
    return row;
  }

  async detail(userId: string, id: string) {
    return this.view(await this.owned(userId, id));
  }

  async pagination(userId: string, { skip = 0, take = 20 }: PaginationDto<unknown>) {
    const [rows, total] = await this.repo().findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      skip,
      take: Math.min(take || 20, 100),
    });
    return { data: rows.map(row => this.view(row)), total };
  }

  async dispute(userId: string, id: string, note: string) {
    const row = await this.owned(userId, id);
    if (row.status !== 'GRADED') throw new BusinessException('Bài này chưa có điểm để báo sai');
    row.disputeNote = note;
    return this.view(await this.repo().save(row));
  }

  /** Tiêu chí lấy từ bảng rubric trong trang quản trị nếu có, không thì dùng bộ chung. */
  private async criteriaFor(examCode?: string) {
    if (examCode) {
      const [row] = await this.ds.query(
        `SELECT r."criteriaJson", r."maxScore" FROM rubrics r JOIN exam_types e ON e.id = r."examTypeId"
         WHERE e.code = $1 AND r."isDeleted" = false AND upper(r."skillCode") = 'WRITING'
         ORDER BY r."createdAt" DESC LIMIT 1`,
        [examCode],
      );
      const criteria = (row?.criteriaJson || []).filter((item: any) => !item.isDeleted);
      if (criteria.length) return { criteria, scaleMax: Number(row.maxScore) };
    }
    return { criteria: DEFAULT_CRITERIA, scaleMax: examCode?.startsWith('IELTS') ? 9 : 10 };
  }

  async evaluate(input: {
    userId?: string;
    language: string;
    question: string;
    content: string;
    criteria: Criterion[];
    scaleMax: number;
  }): Promise<WritingResult | null> {
    const raw = await this.ai.json({
      feature: 'grade_writing',
      userId: input.userId,
      maxTokens: 1500,
      timeoutMs: 60000,
      values: {
        language: LANGUAGE_NAME[input.language],
        question: input.question,
        criteria: input.criteria.map(item => `${item.code}: ${item.name}`).join('; '),
        scaleMax: input.scaleMax,
        answer: input.content,
      },
    });
    return raw && readWritingResult(raw, input);
  }

  async grade(id: string) {
    // Giành bài bằng một câu lệnh để hai tiến trình không chấm trùng.
    const claimed = await this.repo().update(
      { id, status: 'PENDING' },
      { status: 'GRADING', updatedAt: new Date() },
    );
    if (!claimed.affected) return;
    const row = await this.repo().findOneBy({ id });
    const { criteria, scaleMax } = await this.criteriaFor(row.examCode);
    const result = await this.evaluate({
      userId: row.userId,
      language: row.language,
      question: row.promptText,
      content: row.content,
      criteria,
      scaleMax,
    }).catch(() => null);
    await this.repo().update({ id }, {
      status: result ? 'GRADED' : 'FAILED',
      result: result || undefined,
    } as any);
    if (result) {
      await this.platform.notify(
        row.userId,
        'grading_ready',
        'Bài viết đã được chấm',
        row.promptTitle,
        `/writing/${id}`,
      );
    }
  }

  /** Chấm lại bài bị bỏ dở khi máy chủ khởi động lại giữa chừng. */
  @Cron('*/5 * * * *')
  resume() {
    return this.locks.run('writing-resume', async () => {
      await this.ds.query(
        `UPDATE writing_submissions SET status = 'PENDING'
         WHERE status = 'GRADING' AND "updatedAt" < now() - interval '5 minutes'`,
      );
      const rows = await this.ds.query(
        `SELECT id FROM writing_submissions
         WHERE status = 'PENDING' AND "createdAt" < now() - interval '2 minutes' ORDER BY "createdAt" LIMIT 20`,
      );
      for (const row of rows) await this.grade(row.id);
    });
  }

  /** Quản trị viên chấm thử một rubric, không lưu gì. */
  async tryRubric(rubricId: string, text: string) {
    const rubric = await this.ds
      .getRepository(RubricEntity)
      .findOneBy({ id: rubricId, isDeleted: false });
    if (!rubric) throw new NotFoundException('Không tìm thấy rubric');
    const criteria = (rubric.criteriaJson as any[]).filter(item => !item.isDeleted);
    const result = await this.evaluate({
      language: hasHan(text) ? 'zh-Hans' : 'en',
      question: rubric.name,
      content: text,
      criteria,
      scaleMax: Number(rubric.maxScore),
    });
    return { available: Boolean(result), result };
  }
}
