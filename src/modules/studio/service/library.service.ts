import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { DataSource, In } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import {
  ContentAudioEntity,
  ContentReviewEntity,
  ExerciseEntity,
  GradedStoryEntity,
  HanziCharacterEntity,
  LearningItemEntity,
} from '~/entities';
import { SnapshotService } from '../../learn/service';
import { unitsOf } from '../../learn/service/snapshot.types';
import { buildSearchText, LexiconService, toPinyin } from '../../lexicon/service';
import { AuditService } from '../../platform/service';
import { UploadFileService } from '../../upload-file/upload-file.service';
import { CourseBuilderService, exerciseTitle } from './course-builder.service';
import { defaultVoice, synthesize, VOICES } from './tts';

const KINDS = ['word', 'char', 'grammar', 'sentence', 'sound'];
const LANGUAGES = ['en', 'zh-Hans'];
const GENERATE_LIMIT = 100;
const cap = (take?: number, max = 200) => Math.min(take || 20, max);

/** Mục kiến thức, âm thanh, truyện và tỷ lệ sai trong trang quản trị. */
@Injectable()
export class LibraryService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly snapshots: SnapshotService,
    private readonly lexicon: LexiconService,
    private readonly uploads: UploadFileService,
    private readonly builder: CourseBuilderService,
    private readonly audit: AuditService,
  ) {}

  // ---------- Âm thanh ----------

  private audios() {
    return this.ds.getRepository(ContentAudioEntity);
  }

  /** Lập danh sách câu cần âm thanh từ nội dung đã duyệt của khóa. */
  async syncAudio(courseId: string) {
    const { snapshot } = await this.snapshots.build(courseId);
    const texts = new Map<string, { text: string; lang: string }>();
    const walk = (value: any) => {
      if (Array.isArray(value)) return value.forEach(walk);
      if (!value || typeof value !== 'object') return;
      if (value.ttsText && value.lang && value.lang !== 'vi') {
        texts.set(`${value.lang}:${value.ttsText}`, { text: value.ttsText, lang: value.lang });
      }
      Object.values(value).forEach(walk);
    };
    walk(unitsOf(snapshot).flatMap(unit => unit.lessons.flatMap(lesson => lesson.exercises)));
    const rows = [...texts.values()].map(item => ({
      ...item,
      courseId,
      voice: defaultVoice(item.lang),
      textHash: createHash('sha1').update(item.text).digest('hex'),
    }));
    for (let i = 0; i < rows.length; i += 500) {
      await this.audios()
        .createQueryBuilder()
        .insert()
        .values(rows.slice(i, i + 500))
        .orIgnore()
        .execute();
    }
    return rows.length;
  }

  async audioPage({ skip = 0, take = 20, where = {} }: PaginationDto<any>) {
    if (where?.courseId) await this.syncAudio(where.courseId);
    const filter: Record<string, any> = {};
    for (const key of ['courseId', 'voice', 'status']) if (where?.[key]) filter[key] = where[key];
    const [data, total] = await this.audios().findAndCount({
      where: filter,
      order: { createdAt: 'ASC', text: 'ASC' },
      skip,
      take: cap(take),
    });
    return { data, total };
  }

  async audioCounts(courseId?: string) {
    const rows = await this.ds.query(
      `SELECT status, count(*)::int AS count FROM content_audios
       WHERE ($1::uuid IS NULL OR "courseId" = $1) GROUP BY 1`,
      [courseId || null],
    );
    const counts = { MISSING: 0, REVIEW: 0, OK: 0, REJECTED: 0 };
    for (const row of rows) counts[row.status] = row.count;
    return { ...counts, voices: Object.entries(VOICES).map(([code, item]) => ({ code, ...item })) };
  }

  private async makeAudio(text: string, voice: string, speed = 1): Promise<string> {
    const audio = await synthesize(text, voice, speed);
    const name = `${voice}-${createHash('sha1')
      .update(speed === 1 ? text : `${speed}|${text}`)
      .digest('hex')}.mp3`;
    return (await this.uploads.uploadBuffer(audio, 'audio/mpeg', name, 'content-audio')).fileUrl;
  }

  /** Tạo âm thanh cho một câu đang soạn; người soạn nghe rồi tự gắn đường dẫn vào câu. */
  async exerciseAudio(id: string, body: { text: string; voice?: string; speed?: number }) {
    const exercise = await this.builder.exercise(id);
    const text = String(body.text || '').trim();
    if (!text || text.length > 500) throw new BusinessException('Câu đọc cần từ 1 đến 500 ký tự');
    const voice = body.voice || defaultVoice(exercise.course.toLang);
    if (!VOICES[voice]) throw new BusinessException('Giọng đọc không hợp lệ');
    const speed = Math.min(Math.max(Number(body.speed) || 1, 0.5), 1.5);
    return { url: await this.makeAudio(text, voice, speed) };
  }

  /** Tạo lần lượt; câu nào lỗi thì ghi lý do rồi làm tiếp. Mỗi lần gọi tối đa 100 câu. */
  async generateAudio(body: { courseId: string; voice?: string; ids?: string[] }) {
    if (body.voice && !VOICES[body.voice]) throw new BusinessException('Giọng đọc không hợp lệ');
    if (body.courseId) await this.syncAudio(body.courseId);
    const rows = await this.audios().find({
      where: {
        ...(body.courseId ? { courseId: body.courseId } : {}),
        ...(body.ids?.length ? { id: In(body.ids) } : { status: In(['MISSING', 'REJECTED']) }),
      },
      order: { createdAt: 'ASC' },
      take: GENERATE_LIMIT,
    });
    const run = async () => {
      for (const row of rows) {
        const voice = body.voice && VOICES[body.voice].lang === row.lang ? body.voice : row.voice;
        try {
          const audioUrl = await this.makeAudio(row.text, voice);
          await this.audios().update({ id: row.id }, { audioUrl, status: 'REVIEW', note: null });
        } catch (error: any) {
          await this.audios().update(
            { id: row.id },
            { note: `Tạo lỗi: ${String(error?.message || error).slice(0, 200)}` },
          );
        }
      }
    };
    void run();
    return { queued: rows.length };
  }

  async setAudioStatus(id: string, status: string, note?: string) {
    if (!['REVIEW', 'OK', 'REJECTED'].includes(status)) {
      throw new BusinessException('Trạng thái không hợp lệ');
    }
    const row = await this.audios().findOneBy({ id });
    if (!row) throw new NotFoundException('Không tìm thấy âm thanh');
    if (status === 'OK' && !row.audioUrl) throw new BusinessException('Câu này chưa có âm thanh');
    row.status = status;
    row.note = note ?? null;
    return this.audios().save(row);
  }

  // ---------- Mục kiến thức ----------

  private items() {
    return this.ds.getRepository(LearningItemEntity);
  }

  itemView(row: LearningItemEntity) {
    const { data, reading } = row;
    return {
      id: row.id,
      language: row.language,
      kind: row.kind,
      key: row.key,
      reading,
      data: { ...data, ...(row.language === 'en' ? { ipa: reading } : { pinyin: reading }) },
      level: row.level,
      translations: { vi: row.meaningVi, en: row.meaningEn },
      source: row.source,
      license: row.license,
      audioUrls: row.audioUrls,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  async itemsPage({ skip = 0, take = 20, where = {} }: PaginationDto<any>) {
    const query = this.items()
      .createQueryBuilder('i')
      .where('i."isDeleted" = false AND i."ownerUserId" IS NULL');
    for (const key of ['language', 'kind', 'level', 'source']) {
      if (where?.[key]) query.andWhere(`i.${key} = :${key}`, { [key]: where[key] });
    }
    if (where?.keyword) {
      query.andWhere('(i.key ILIKE :raw OR i."searchText" LIKE la_unaccent(:kw))', {
        raw: `%${where.keyword}%`,
        kw: `%${where.keyword}%`,
      });
    }
    const [rows, total] = await query
      .orderBy('i.createdAt', 'DESC')
      .addOrderBy('i.key')
      .skip(skip)
      .take(cap(take))
      .getManyAndCount();
    return { data: rows.map(row => this.itemView(row)), total };
  }

  private async findItem(id: string) {
    const row = await this.items().findOneBy({ id, isDeleted: false });
    if (!row || row.ownerUserId) throw new NotFoundException('Không tìm thấy mục kiến thức');
    return row;
  }

  async item(id: string) {
    const row = await this.findItem(id);
    const [usages, [memory]] = await Promise.all([
      this.ds.query(
        `SELECT e.id, e.type, u.name || ' · ' || l.name AS label,
           (SELECT round((count(*) FILTER (WHERE NOT a.correct))::numeric / NULLIF(count(*), 0), 4)::float
            FROM answer_events a WHERE a."exerciseId"::text = e.id::text AND a.attempt = 1 AND NOT a."isSkipped") AS "errorRate"
         FROM exercises e JOIN learn_lessons l ON l.id = e."lessonId" JOIN learn_units u ON u.id = l."unitId"
         WHERE e."isDeleted" = false AND e."itemIds" @> $1::jsonb ORDER BY label LIMIT 100`,
        [JSON.stringify([id])],
      ),
      this.ds.query(
        `SELECT
           (SELECT round((count(*) FILTER (WHERE correct))::numeric / NULLIF(count(*), 0), 4)::float FROM review_logs
            WHERE "itemId" = $1 AND "stateBefore" = 2 AND "createdAt" > now() - interval '7 days') AS "retention7d",
           (SELECT round(avg(stability)::numeric, 1)::float FROM memory_cards WHERE "itemId" = $1 AND reps > 0) AS average,
           (SELECT count(DISTINCT "userId")::int FROM memory_cards WHERE "itemId" = $1) AS learners`,
        [id],
      ),
    ]);
    return { ...this.itemView(row), usages, memory };
  }

  async saveItem(body: Record<string, any>, user: UserDto, id?: string) {
    const row = id
      ? await this.findItem(id)
      : this.items().create({ createdBy: user.id, data: {} });
    if (!id) {
      if (!LANGUAGES.includes(body.language)) throw new BusinessException('Ngôn ngữ không hợp lệ');
      if (!KINDS.includes(body.kind)) throw new BusinessException('Loại mục không hợp lệ');
      row.language = body.language;
      row.kind = body.kind;
    }
    if (body.key !== undefined || !id)
      row.key = String(body.key || '')
        .trim()
        .slice(0, 255);
    if (!row.key) throw new BusinessException('Thiếu nội dung mục');
    const { pinyin, ipa, ...data } = (body.data || {}) as Record<string, any>;
    if (body.data) row.data = { ...row.data, ...data };
    const reading = row.language === 'en' ? ipa : pinyin;
    if (reading !== undefined) row.reading = reading || null;
    if (!row.reading && row.language === 'zh-Hans') row.reading = toPinyin(row.key);
    if (body.translations?.vi !== undefined || !id) {
      row.meaningVi = String(body.translations?.vi || body.meaningVi || '').trim();
    }
    if (!row.meaningVi) throw new BusinessException('Thiếu nghĩa tiếng Việt');
    if (body.translations?.en !== undefined) row.meaningEn = body.translations.en;
    for (const key of ['level', 'source', 'license'] as const) {
      if (body[key] !== undefined) row[key] = body[key];
    }
    if (Array.isArray(body.audioUrls)) row.audioUrls = body.audioUrls.filter(Boolean);
    row.searchText = buildSearchText({
      key: row.key,
      reading: row.reading,
      meaningVi: row.meaningVi,
      meaningEn: row.meaningEn,
      hanViet: row.data.hanViet,
    });
    row.updatedBy = user.id;
    const { language, kind, key } = row;
    const twin = await this.ds.query(
      `SELECT id FROM learning_items WHERE language = $1 AND kind = $2 AND key = $3
         AND "isDeleted" = false AND "ownerUserId" IS NULL AND ($4::uuid IS NULL OR id <> $4)`,
      [language, kind, key, id || null],
    );
    if (twin.length) throw new BusinessException(`"${key}" đã có trong kho`);
    const saved = await this.items().save(row);
    if (saved.kind === 'char') await this.saveCharacter(saved);
    return this.itemView(saved);
  }

  /** Mục loại chữ Hán cập nhật luôn bảng chữ dùng cho dạng viết và tra chữ. */
  private async saveCharacter(item: LearningItemEntity) {
    if ([...item.key].length !== 1) return;
    const { hanViet, strokes, radical, components, confusables } = item.data;
    await this.ds.getRepository(HanziCharacterEntity).upsert(
      {
        char: item.key,
        pinyin: item.reading || toPinyin(item.key),
        meaningVi: item.meaningVi,
        level: item.level,
        source: item.source,
        ...(hanViet ? { hanViet } : {}),
        ...(strokes ? { strokeCount: Number(strokes) } : {}),
        ...(radical ? { radical } : {}),
        ...(Array.isArray(components) ? { components } : {}),
        ...(Array.isArray(confusables) ? { confusables } : {}),
      },
      ['char'],
    );
  }

  /** Nhập nhiều mục; trùng thì cập nhật, dòng lỗi được báo lại kèm số dòng. */
  async importItems(rows: Record<string, any>[], user: UserDto) {
    if (!Array.isArray(rows) || !rows.length) throw new BusinessException('Tệp không có dòng nào');
    if (rows.length > 5000) throw new BusinessException('Mỗi lần nhập tối đa 5.000 dòng');
    const result = { created: 0, updated: 0, errors: [] as { row: number; message: string }[] };
    for (const [i, body] of rows.entries()) {
      try {
        const old = await this.items()
          .createQueryBuilder('i')
          .where('i.language = :language AND i.kind = :kind AND i.key = :key', {
            language: body.language,
            kind: body.kind,
            key: String(body.key || '').trim(),
          })
          .andWhere('i."isDeleted" = false AND i."ownerUserId" IS NULL')
          .getOne();
        await this.saveItem(body, user, old?.id);
        if (old) result.updated++;
        else result.created++;
      } catch (error: any) {
        result.errors.push({ row: i + 1, message: error?.message || 'Dòng không hợp lệ' });
      }
    }
    await this.audit.log(
      user,
      'CREATE',
      'LearningItem',
      null,
      `Nhập ${result.created} mục mới, cập nhật ${result.updated}, lỗi ${result.errors.length}`,
    );
    return result;
  }

  async itemTts(id: string, voice?: string) {
    const row = await this.findItem(id);
    const url = await this.makeAudio(
      row.key,
      voice && VOICES[voice] ? voice : defaultVoice(row.language),
    );
    row.audioUrls = [url, ...row.audioUrls.filter(item => item !== url)];
    return this.itemView(await this.items().save(row));
  }

  // ---------- Tỷ lệ sai ----------

  async errorRates({ skip = 0, take = 20, where = {} }: PaginationDto<any>) {
    const minAttempts = Math.max(1, Number(where?.minAttempts) || 20);
    const params = [where?.courseId || null, where?.unitId || null, minAttempts];
    const base = `FROM exercises e JOIN learn_lessons l ON l.id = e."lessonId" JOIN learn_units u ON u.id = l."unitId"
      JOIN (SELECT "exerciseId"::text AS id, count(*)::int AS attempts, count(*) FILTER (WHERE NOT correct)::int AS wrong
            FROM answer_events WHERE attempt = 1 AND NOT "isSkipped" GROUP BY 1) s ON s.id = e.id::text
      WHERE e."isDeleted" = false AND s.attempts >= $3
        AND ($1::uuid IS NULL OR e."courseId" = $1) AND ($2::uuid IS NULL OR u.id = $2)`;
    const [[count], rows] = await Promise.all([
      this.ds.query(`SELECT count(*)::int AS n ${base}`, params),
      this.ds.query(
        `SELECT e.id, e.type, e.payload, u.name AS unit, l.name AS lesson, s.attempts, s.wrong,
           t."answerText" AS "topWrongAnswer", t.n AS "topCount"
         ${base.replace(
           'WHERE e."isDeleted"',
           `LEFT JOIN LATERAL (SELECT "answerText", count(*)::int AS n FROM answer_events
              WHERE "exerciseId"::text = e.id::text AND attempt = 1 AND NOT correct AND NOT "isSkipped" AND "answerText" IS NOT NULL
              GROUP BY 1 ORDER BY 2 DESC LIMIT 1) t ON true WHERE e."isDeleted"`,
         )}
         ORDER BY s.wrong::float / s.attempts DESC, s.attempts DESC OFFSET $4 LIMIT $5`,
        [...params, skip, cap(take)],
      ),
    ]);
    return {
      total: count.n,
      data: rows.map((row: any) => ({
        exerciseId: row.id,
        title: exerciseTitle(row.type, row.payload),
        type: row.type,
        location: `${row.unit} · ${row.lesson}`,
        attempts: row.attempts,
        errorRate: ratio(row.wrong, row.attempts),
        topWrongAnswer: row.topWrongAnswer,
        topWrongShare: row.topCount ? ratio(row.topCount, row.wrong) : null,
      })),
    };
  }

  async errorRate(exerciseId: string) {
    const exercise = await this.ds.getRepository(ExerciseEntity).findOneBy({ id: exerciseId });
    if (!exercise) throw new NotFoundException('Không tìm thấy câu');
    const filter = `"exerciseId"::text = $1 AND attempt = 1 AND NOT "isSkipped"`;
    const [[stats], answers] = await Promise.all([
      this.ds.query(
        `SELECT count(*)::int AS attempts, count(*) FILTER (WHERE NOT correct)::int AS wrong,
           round(avg("durationMs"))::int AS "avgDurationMs", count(*) FILTER (WHERE "hintUsed")::int AS hints
         FROM answer_events WHERE ${filter}`,
        [exerciseId],
      ),
      this.ds.query(
        `SELECT "answerText" AS text, bool_or(correct) AS correct, count(*)::int AS n FROM answer_events
         WHERE ${filter} AND "answerText" IS NOT NULL GROUP BY 1 ORDER BY 3 DESC LIMIT 10`,
        [exerciseId],
      ),
    ]);
    const top = answers.find((item: any) => !item.correct);
    return {
      exerciseId,
      title: exerciseTitle(exercise.type, exercise.payload),
      type: exercise.type,
      location: await this.builder.location(exercise.lessonId),
      attempts: stats.attempts,
      errorRate: stats.attempts ? ratio(stats.wrong, stats.attempts) : null,
      topWrongAnswer: top?.text ?? null,
      topWrongShare: top && stats.wrong ? ratio(top.n, stats.wrong) : null,
      avgDurationMs: stats.avgDurationMs,
      hintRate: stats.attempts ? ratio(stats.hints, stats.attempts) : null,
      answers: answers.map((item: any) => ({
        text: item.text,
        correct: item.correct,
        share: ratio(item.n, stats.attempts),
      })),
    };
  }

  /** Đưa câu sai nhiều vào hàng chờ xem lại. */
  async sendToReview(exerciseId: string, note: string | undefined, user: UserDto) {
    const detail = await this.errorRate(exerciseId);
    const exercise = await this.ds.getRepository(ExerciseEntity).findOneBy({ id: exerciseId });
    const repo = this.ds.getRepository(ContentReviewEntity);
    const open = await repo.findOneBy({
      targetId: exerciseId,
      status: 'REPORTED',
      isDeleted: false,
    });
    if (open) return { id: open.id, created: false };
    const percent = detail.errorRate === null ? '?' : Math.round(detail.errorRate * 100);
    const row = await repo.save(
      repo.create({
        targetType: 'exercise',
        targetId: exerciseId,
        courseId: exercise.courseId,
        title: detail.title,
        location: detail.location,
        exerciseType: exercise.type,
        source: 'EDITOR',
        status: 'REPORTED',
        submittedById: user.id,
        createdBy: user.id,
        comments: [
          {
            author: user.fullName || user.name || user.username || 'Quản trị viên',
            authorId: user.id,
            body: note || `Tỷ lệ sai ${percent}% trên ${detail.attempts} lượt, cần xem lại`,
            createdAt: new Date().toISOString(),
          },
        ],
      }),
    );
    return { id: row.id, created: true };
  }

  // ---------- Truyện ----------

  private stories() {
    return this.ds.getRepository(GradedStoryEntity);
  }

  async storiesPage({ skip = 0, take = 20, where = {} }: PaginationDto<any>) {
    const query = this.stories().createQueryBuilder('s').where('s."isDeleted" = false');
    for (const key of ['language', 'level', 'status']) {
      if (where?.[key]) query.andWhere(`s.${key} = :${key}`, { [key]: where[key] });
    }
    if (where?.keyword) {
      query.andWhere('(s.title ILIKE :kw OR s."titleVi" ILIKE :kw)', { kw: `%${where.keyword}%` });
    }
    const [rows, total] = await query
      .orderBy('s.createdAt', 'DESC')
      .skip(skip)
      .take(cap(take))
      .getManyAndCount();
    return {
      total,
      data: rows.map(({ pages, questions, ...row }) => ({
        ...row,
        sentenceCount: pages.reduce((sum, page) => sum + page.sentences.length, 0),
        questionCount: questions.length,
      })),
    };
  }

  async story(id: string) {
    const row = await this.stories().findOneBy({ id, isDeleted: false });
    if (!row) throw new NotFoundException('Không tìm thấy truyện');
    const items = await this.lexicon.byIds(row.itemIds);
    return { ...row, items: [...items.values()].map(item => this.lexicon.toItem(item)) };
  }

  async saveStory(body: Record<string, any>, user: UserDto, id?: string) {
    const row = id
      ? await this.stories().findOneBy({ id, isDeleted: false })
      : this.stories().create({ createdBy: user.id });
    if (!row) throw new NotFoundException('Không tìm thấy truyện');
    if (!id && !LANGUAGES.includes(body.language))
      throw new BusinessException('Ngôn ngữ không hợp lệ');
    for (const key of ['language', 'level', 'title', 'titleVi', 'icon'] as const) {
      if (body[key] !== undefined) row[key] = String(body[key] ?? '').trim();
    }
    if (body.minutes !== undefined) {
      row.minutes = Math.min(60, Math.max(1, Math.round(Number(body.minutes)) || 1));
    }
    if (!row.title || !row.level) throw new BusinessException('Truyện cần có tên và cấp độ');
    if (body.pages !== undefined) {
      const ok =
        Array.isArray(body.pages) &&
        body.pages.every(
          (page: any) =>
            Array.isArray(page?.sentences) &&
            page.sentences.length &&
            page.sentences.every((item: any) => String(item?.text || '').trim()),
        );
      if (!ok) throw new BusinessException('Mỗi trang cần ít nhất một câu có nội dung');
      row.pages = body.pages;
    }
    if (body.questions !== undefined) {
      const ok =
        Array.isArray(body.questions) &&
        body.questions.every(
          (item: any) =>
            String(item?.question || item?.prompt || '').trim() &&
            Array.isArray(item?.options) &&
            item.options.length >= 2 &&
            item.options.filter((option: any) => option?.correct === true).length === 1,
        );
      if (!ok)
        throw new BusinessException('Mỗi câu hỏi cần ít nhất 2 lựa chọn và đúng 1 đáp án đúng');
      row.questions = body.questions;
    }
    if (Array.isArray(body.itemIds)) {
      const known = await this.lexicon.byIds(body.itemIds);
      row.itemIds = body.itemIds.filter(item => known.has(item));
    }
    // Sửa nội dung thì phải duyệt lại, kể cả bước người bản ngữ.
    row.status = 'DRAFT';
    row.nativeApprovedAt = null;
    row.updatedBy = user.id;
    const saved = await this.stories().save(row);
    await this.ds
      .getRepository(ContentReviewEntity)
      .update(
        { targetId: saved.id, status: In(['PENDING', 'CHANGES_REQUESTED']) },
        { isDeleted: true },
      );
    return this.story(saved.id);
  }

  @DefTransaction()
  async removeStory(id: string, user: UserDto) {
    const row = await this.story(id);
    await this.stories().update(
      { id },
      { isDeleted: true, deletedAt: new Date(), deletedBy: user.id },
    );
    await this.ds.getRepository(ContentReviewEntity).update({ targetId: id }, { isDeleted: true });
    await this.audit.log(user, 'DELETE', 'GradedStory', id, `Xóa truyện ${row.title}`);
  }
}

const ratio = (part: number, whole: number) => Math.round((10000 * part) / whole) / 10000;
