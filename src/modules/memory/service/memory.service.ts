import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { PaginationDto } from '~/dto';
import {
  LearningItemEntity,
  MemoryCardEntity,
  ReviewLogEntity,
  UserVocabularyStateEntity,
} from '~/entities';
import { stripDiacritics } from '../../exercise/core';
import { EngagementService, QuestService } from '../../engagement/service';
import { CustomWord, LexiconService } from '../../lexicon/service';
import { addDays, localDate, startOfLocalDay } from '../../platform/helpers';
import { PlatformService } from '../../platform/service';
import { FinishReviewDto, ReviewAnswerDto, ReviewItemFilterDto } from '../dto';
import { intervals, memoryPercent, RatingCode, schedule } from './fsrs';

const SECONDS_PER_CARD = 8;
const STRONG_STABILITY = 21;
const REQUEUE_MS = 20 * 60000;

type RateInput = {
  userId: string;
  itemId: string;
  cardType: string;
  rating: RatingCode;
  source: string;
  durationMs?: number;
  clientId?: string;
};

/** Trí nhớ của người học: mỗi (mục kiến thức, loại thẻ) có một lịch FSRS. */
@Injectable()
export class MemoryService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly platform: PlatformService,
    private readonly engagement: EngagementService,
    private readonly quests: QuestService,
    private readonly lexicon: LexiconService,
  ) {}

  private cards() {
    return this.ds.getRepository(MemoryCardEntity);
  }

  async addItems(
    userId: string,
    itemIds: string[],
    cardTypes: string[] = ['RECOGNITION', 'RECALL'],
  ) {
    if (!itemIds.length) return;
    const due = new Date();
    await this.cards()
      .createQueryBuilder()
      .insert()
      .values(
        itemIds.flatMap(itemId => cardTypes.map(cardType => ({ userId, itemId, cardType, due }))),
      )
      .orIgnore()
      .execute();
  }

  @DefTransaction()
  async rate(input: RateInput): Promise<MemoryCardEntity> {
    const { userId, itemId, cardType, rating } = input;
    await this.addItems(userId, [itemId], [cardType]);
    const card = await this.cards().findOne({
      where: { userId, itemId, cardType },
      lock: { mode: 'pessimistic_write' },
    });
    if (input.clientId) {
      const done = await this.ds
        .getRepository(ReviewLogEntity)
        .existsBy({ userId, clientId: input.clientId });
      if (done) return card;
    }
    const stateBefore = card.state;
    Object.assign(card, schedule(card, rating));
    if (rating === 'AGAIN') card.wrongCount += 1;
    await this.cards().save(card);
    await this.ds.getRepository(ReviewLogEntity).insert({
      userId,
      cardId: card.id,
      itemId,
      rating,
      correct: rating !== 'AGAIN',
      stateBefore,
      stability: card.stability,
      difficulty: card.difficulty,
      durationMs: Math.min(input.durationMs || 0, 600000),
      source: input.source,
      clientId: input.clientId,
      createdBy: userId,
    });
    await this.syncLegacy(userId, itemId);
    return card;
  }

  /** Ghi hạn ôn gần nhất về bảng v1 để các màn từ vựng cũ thấy cùng một lịch. */
  private async syncLegacy(userId: string, itemId: string) {
    await this.ds.query(
      `UPDATE user_vocabulary_states s SET "nextReviewAt" = c.due
       FROM learning_items i, (SELECT MIN(due) AS due FROM memory_cards WHERE "userId" = $1 AND "itemId" = $2) c
       WHERE i.id = $2 AND s."vocabularyId" = i."legacyVocabularyId" AND s."userId" = $1 AND s."isDeleted" = false`,
      [userId, itemId],
    );
  }

  /** Câu trả lời ở phiên học từ vựng v1. Trả lịch FSRS để v1 dùng chung. */
  async rateVocabulary(
    userId: string,
    vocabularyId: string,
    rating: RatingCode,
    durationMs?: number,
  ) {
    const item = await this.lexicon.itemOfVocabulary(vocabularyId);
    if (!item) return null;
    return this.rate({
      userId,
      itemId: item.id,
      cardType: 'RECOGNITION',
      rating,
      source: 'vocabulary',
      durationMs,
    });
  }

  /** Từ đã học ở v1 trước khi có 2.0: tạo thẻ giữ nguyên hạn ôn cũ. Chỉ chạy khi còn từ chưa chuyển. */
  private async importLegacy(userId: string) {
    const rows: UserVocabularyStateEntity[] = await this.ds
      .getRepository(UserVocabularyStateEntity)
      .createQueryBuilder('s')
      .where('s.userId = :userId AND s.isDeleted = false', { userId })
      .andWhere(
        `NOT EXISTS (SELECT 1 FROM learning_items i JOIN memory_cards c ON c."itemId" = i.id
          WHERE i."legacyVocabularyId" = s."vocabularyId" AND c."userId" = s."userId")`,
      )
      .take(300)
      .getMany();
    for (const row of rows) {
      const item = await this.lexicon.itemOfVocabulary(row.vocabularyId);
      if (!item) continue;
      const reviewed = Boolean(row.lastReviewedAt && row.repetitionCount);
      await this.cards()
        .createQueryBuilder()
        .insert()
        .values({
          userId,
          itemId: item.id,
          cardType: 'RECOGNITION',
          due: row.nextReviewAt || new Date(),
          ...(reviewed
            ? {
                state: 2,
                reps: row.repetitionCount,
                lapses: row.lapseCount,
                stability: Math.max(0.5, row.intervalDays),
                difficulty: Math.min(10, Math.max(1, Number(row.difficulty) || 5)),
                scheduledDays: row.intervalDays,
                lastReviewedAt: row.lastReviewedAt,
                wrongCount: row.incorrectCount,
              }
            : {}),
        })
        .orIgnore()
        .execute();
    }
  }

  async dueCount(userId: string): Promise<{ count: number; minutes: number }> {
    const count = await this.cards()
      .createQueryBuilder('c')
      .where('c.userId = :userId AND c.due <= now()', { userId })
      .getCount();
    const { maxDailyReviewCards } = await this.platform.settings();
    const capped = Math.min(count, maxDailyReviewCards);
    return { count: capped, minutes: Math.ceil((capped * SECONDS_PER_CARD) / 60) };
  }

  async summary(userId: string) {
    await this.importLegacy(userId);
    const timezone = await this.platform.timezone(userId);
    const today = localDate(new Date(), timezone);
    const tomorrowEnd = startOfLocalDay(addDays(today, 2), timezone);
    const [due, kinds, attention, forecast, [memory], [notebook], [next]] = await Promise.all([
      this.dueCount(userId),
      this.ds.query(
        `SELECT i.kind, COUNT(*)::int AS count FROM memory_cards c JOIN learning_items i ON i.id = c."itemId"
         WHERE c."userId" = $1 AND c.due <= now() GROUP BY i.kind`,
        [userId],
      ),
      this.ds.query(
        `SELECT "itemId", SUM("wrongCount")::int AS wrong, SUM(lapses)::int AS lapses,
           EXTRACT(DAY FROM now() - MAX("lastReviewedAt"))::int AS days
         FROM memory_cards WHERE "userId" = $1 AND stability < $2
         GROUP BY "itemId" HAVING SUM("wrongCount") >= 2 ORDER BY 2 DESC LIMIT 5`,
        [userId, STRONG_STABILITY],
      ),
      this.ds.query(
        `SELECT TO_CHAR(GREATEST(c.due, now()) AT TIME ZONE $2, 'YYYY-MM-DD') AS date, COUNT(*)::int AS count
         FROM memory_cards c WHERE c."userId" = $1 AND c.due < $3 GROUP BY 1`,
        [userId, timezone, startOfLocalDay(addDays(today, 7), timezone)],
      ),
      this.ds.query(
        `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE s >= $2)::int AS strong,
           COUNT(*) FILTER (WHERE r = 0)::int AS fresh,
           (SELECT CASE WHEN COUNT(*) >= 10 THEN ROUND(100.0 * COUNT(*) FILTER (WHERE correct) / COUNT(*))::int END
            FROM review_logs WHERE "userId" = $1 AND "stateBefore" = 2 AND "createdAt" > now() - interval '30 days') AS retention
         FROM (SELECT MIN(stability) AS s, SUM(reps) AS r FROM memory_cards WHERE "userId" = $1 GROUP BY "itemId") x`,
        [userId, STRONG_STABILITY],
      ),
      this.ds.query(
        `SELECT (SELECT COUNT(*) FROM user_vocabulary_states WHERE "userId" = $1 AND "isSaved" AND "isDeleted" = false)::int
           + (SELECT COUNT(*) FROM learning_items WHERE "ownerUserId" = $1 AND "isDeleted" = false)::int AS count`,
        [userId],
      ),
      this.ds.query(
        `SELECT MIN(due) AS due FROM memory_cards WHERE "userId" = $1 AND due > now()`,
        [userId],
      ),
    ]);
    const items = await this.lexicon.byIds(attention.map((row: any) => row.itemId));
    const byDate = new Map(forecast.map((row: any) => [row.date, row.count]));
    const [tomorrow] = await this.ds.query(
      'SELECT COUNT(*)::int AS count FROM memory_cards WHERE "userId" = $1 AND due > now() AND due < $2',
      [userId, tomorrowEnd],
    );
    const byKind = { word: 0, grammar: 0, sound: 0, char: 0, sentence: 0 };
    for (const row of kinds) byKind[row.kind] = row.count;
    return {
      due: due.count,
      minutes: due.minutes,
      byKind,
      attention: attention
        .filter((row: any) => items.has(row.itemId))
        .map((row: any) => ({
          item: this.lexicon.toItem(items.get(row.itemId)),
          reason: row.lapses > 0 ? 'LAPSED' : 'WRONG',
          wrongCount: row.wrong,
          days: row.days || 0,
        })),
      forecast: Array.from({ length: 7 }, (_, i) => {
        const date = addDays(today, i);
        return { date, count: byDate.get(date) || 0 };
      }),
      memory: {
        total: memory.total,
        strong: memory.strong,
        fresh: memory.fresh,
        learning: memory.total - memory.strong - memory.fresh,
        retention30d: memory.retention,
      },
      notebookCount: notebook.count,
      nextDueAt: next.due || undefined,
      dueTomorrow: tomorrow.count,
    };
  }

  async due(userId: string, options: { limit?: number; ahead?: boolean; courseId?: string }) {
    await this.importLegacy(userId);
    const limit = Math.min(Math.max(Number(options.limit) || 20, 1), 50);
    const timezone = await this.platform.timezone(userId);
    const until = options.ahead
      ? startOfLocalDay(addDays(localDate(new Date(), timezone), 2), timezone)
      : new Date();
    const qb = this.cards()
      .createQueryBuilder('c')
      .innerJoin(LearningItemEntity, 'i', 'i.id = c.itemId AND i.isDeleted = false')
      .where('c.userId = :userId AND c.due <= :until', { userId, until });
    if (options.courseId) {
      qb.andWhere(`i.language = (SELECT "toLang" FROM learn_courses WHERE id = :courseId)`, {
        courseId: options.courseId,
      });
    }
    const rows = await qb.orderBy('c.due', 'ASC').take(limit).getMany();
    const items = await this.lexicon.byIds(rows.map(row => row.itemId));
    return rows.map(row => {
      const item = this.lexicon.toItem(items.get(row.itemId));
      const typing =
        row.cardType === 'RECALL' && ['word', 'char'].includes(item.kind) && row.reps >= 2;
      return {
        cardId: row.id,
        cardType: row.cardType,
        mode: typing ? 'type' : 'flip',
        item,
        cloze: row.cardType === 'RECALL' ? cloze(item) : undefined,
        intervals: intervals(row),
      };
    });
  }

  async answer(userId: string, dto: ReviewAnswerDto) {
    const card = await this.cards().findOneBy({ id: dto.cardId, userId });
    if (!card) throw new NotFoundException('Không tìm thấy thẻ ôn');
    const next = await this.rate({
      userId,
      itemId: card.itemId,
      cardType: card.cardType,
      rating: dto.rating as RatingCode,
      durationMs: dto.durationMs,
      clientId: dto.clientId,
      source: 'review',
    });
    return {
      cardId: next.id,
      due: next.due,
      requeue: new Date(next.due).getTime() - Date.now() <= REQUEUE_MS,
    };
  }

  /** Kết thúc lượt ôn. Số thẻ lấy từ nhật ký ôn chưa thưởng, không tin số client gửi. */
  @DefTransaction()
  async finish(userId: string, dto: FinishReviewDto) {
    const [last] = await this.ds.query(
      `SELECT MAX("earnedAt") AS at FROM point_ledger_entries WHERE "userId" = $1 AND "sourceType" = 'memory_review'`,
      [userId],
    );
    const since = last.at || new Date(Date.now() - 24 * 3600000);
    const [log] = await this.ds.query(
      `SELECT COUNT(DISTINCT "cardId")::int AS cards FROM review_logs
       WHERE "userId" = $1 AND source = 'review' AND "createdAt" > $2`,
      [userId, since],
    );
    const reviewed = log.cards;
    const xp = reviewed ? Math.min(20, Math.max(5, Math.round(reviewed / 2) + 5)) : 0;
    const result = await this.engagement.study(userId, {
      xp,
      reason: 'REVIEW',
      sourceType: 'memory_review',
      reviewed,
      minutes: Math.min(60, Math.round((dto.durationMs || 0) / 60000)),
      quests: { REVIEW_CARDS: reviewed },
    });
    const timezone = await this.platform.timezone(userId);
    const until = startOfLocalDay(addDays(localDate(new Date(), timezone), 2), timezone);
    const [tomorrow] = await this.ds.query(
      'SELECT COUNT(*)::int AS count FROM memory_cards WHERE "userId" = $1 AND due > now() AND due < $2',
      [userId, until],
    );
    return {
      xp: result.xp,
      dueTomorrow: tomorrow.count,
      streak: {
        current: result.stats.currentStreakDays,
        increased: result.streakIncreased,
        freezes: result.stats.freezeCredits,
        week: await this.engagement.week(userId),
      },
      quests: await this.quests.daily(userId, result.completedQuests),
      dailyGoal: result.dailyGoal,
    };
  }

  async itemsPage(userId: string, body: PaginationDto<ReviewItemFilterDto>) {
    const where = body.where || ({} as ReviewItemFilterDto);
    const base = `FROM (
        SELECT c."itemId", MIN(c.due) AS due, MIN(c.stability) AS stability, SUM(c.reps)::int AS reps,
          SUM(c."wrongCount")::int AS wrong
        FROM memory_cards c WHERE c."userId" = $1 GROUP BY c."itemId"
      ) m JOIN learning_items i ON i.id = m."itemId" AND i."isDeleted" = false`;
    const filters: string[] = [];
    const params: any[] = [userId];
    const add = (sql: (index: number) => string, value: any) => {
      params.push(value);
      filters.push(sql(params.length));
    };
    if (where.keyword) {
      add(
        n => `(i."searchText" LIKE '%' || $${n} || '%' OR i.key LIKE '%' || $${n} || '%')`,
        stripDiacritics(where.keyword),
      );
    }
    if (where.state === 'due') filters.push('m.due <= now()');
    if (where.state === 'weak') filters.push('m.wrong >= 2 AND m.stability < 21');
    if (where.state === 'strong') filters.push('m.stability >= 21');
    const condition = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const counted = await this.ds.query(
      `SELECT i.kind, COUNT(*)::int AS count ${base} ${condition} GROUP BY i.kind`,
      params,
    );
    const counts = { all: 0, word: 0, grammar: 0, sound: 0, char: 0, sentence: 0 };
    for (const row of counted) {
      counts[row.kind] = row.count;
      counts.all += row.count;
    }
    if (where.kind) add(n => `i.kind = $${n}`, where.kind);
    const take = Math.min(Number(body.take) || 20, 100);
    const rows = await this.ds.query(
      `SELECT m.*, i.id ${base} ${filters.length ? `WHERE ${filters.join(' AND ')}` : ''}
       ORDER BY m.due, i.key LIMIT ${take} OFFSET ${Math.max(0, Number(body.skip) || 0)}`,
      params,
    );
    const ids = rows.map((row: any) => row.itemId);
    const items = await this.lexicon.byIds(ids);
    const cards = ids.length ? await this.cards().findBy({ userId, itemId: In(ids) }) : [];
    return {
      data: rows.map((row: any) => {
        const own = cards.filter(card => card.itemId === row.itemId);
        return {
          item: this.lexicon.toItem(items.get(row.itemId)),
          memory: Math.min(...own.map(card => memoryPercent(card))),
          due: row.due,
          state: stateOf(row),
        };
      }),
      total: where.kind ? counts[where.kind] || 0 : counts.all,
      counts,
    };
  }

  async itemDetail(userId: string, itemId: string) {
    const item = await this.lexicon.resolve(itemId);
    const [cards, history, lessons] = await Promise.all([
      this.cards().findBy({ userId, itemId: item.id }),
      this.ds.getRepository(ReviewLogEntity).find({
        where: { userId, itemId: item.id },
        order: { createdAt: 'DESC' },
        take: 20,
      }),
      this.ds.query(
        `SELECT DISTINCT l.id AS "lessonId", l.name AS title FROM exercises e JOIN learn_lessons l ON l.id = e."lessonId"
         WHERE e."itemIds" ? $1 AND e."isDeleted" = false AND l."isDeleted" = false AND l.status = 'PUBLISHED' LIMIT 5`,
        [item.id],
      ),
    ]);
    return {
      item: this.lexicon.toItem(item),
      cards: cards.map(card => ({
        cardId: card.id,
        cardType: card.cardType,
        due: card.due,
        memory: memoryPercent(card),
        reps: card.reps,
        lapses: card.lapses,
      })),
      history: history.map(row => ({
        at: row.createdAt,
        correct: row.correct,
        rating: row.rating,
      })),
      lessons,
    };
  }

  async addOne(userId: string, itemId: string) {
    const item = await this.lexicon.resolve(itemId, true);
    if (item.ownerUserId && item.ownerUserId !== userId) {
      throw new NotFoundException('Không tìm thấy mục này');
    }
    await this.addItems(userId, [item.id]);
    return { itemId: item.id, added: true };
  }

  async addCustomWord(userId: string, input: CustomWord) {
    const item = await this.lexicon.createCustomWord(userId, input);
    await this.addItems(userId, [item.id]);
    return this.lexicon.toItem(item);
  }

  /** Sổ tay gồm từ v1 đã lưu và từ người học tự thêm. */
  async notebook(userId: string, keyword?: string) {
    const rows = await this.ds.query(
      `SELECT * FROM (
         SELECT v.id, v.headword AS word, COALESCE(v."ipaUs", v."ipaUk") AS reading, v."meaningVi", s."noteText" AS note,
           false AS custom, s."nextReviewAt" AS due, s."createdAt", NULL::text AS example
         FROM user_vocabulary_states s JOIN vocabularies v ON v.id = s."vocabularyId"
         WHERE s."userId" = $1 AND s."isSaved" AND s."isDeleted" = false AND v."isDeleted" = false
         UNION ALL
         SELECT i.id, i.key, i.reading, i."meaningVi", i.data->>'note', true,
           (SELECT MIN(due) FROM memory_cards c WHERE c."itemId" = i.id AND c."userId" = $1), i."createdAt",
           i.data->'examples'->0->>'text'
         FROM learning_items i WHERE i."ownerUserId" = $1 AND i."isDeleted" = false
       ) n
       WHERE $2::text IS NULL OR la_unaccent(LOWER(word)) LIKE '%' || $2 || '%' OR la_unaccent(LOWER("meaningVi")) LIKE '%' || $2 || '%'
       ORDER BY "createdAt" DESC LIMIT 500`,
      [userId, keyword ? stripDiacritics(keyword) : null],
    );
    return { data: rows, total: rows.length };
  }

  @DefTransaction()
  async removeFromNotebook(userId: string, id: string) {
    const own = await this.ds
      .getRepository(LearningItemEntity)
      .findOneBy({ id, ownerUserId: userId, isDeleted: false });
    if (own) {
      await this.cards().delete({ userId, itemId: id });
      await this.ds
        .getRepository(LearningItemEntity)
        .update(id, { isDeleted: true, deletedAt: new Date(), deletedBy: userId });
      return;
    }
    const result = await this.ds
      .getRepository(UserVocabularyStateEntity)
      .update({ userId, vocabularyId: id }, { isSaved: false, updatedBy: userId });
    if (!result.affected) throw new NotFoundException('Từ này không có trong sổ tay');
  }
}

function stateOf(row: { due: Date; stability: number; wrong: number }) {
  if (new Date(row.due) <= new Date()) return 'due';
  if (row.stability >= STRONG_STABILITY) return 'strong';
  return row.wrong >= 2 ? 'weak' : 'learning';
}

/** Câu ví dụ có đục lỗ từ đang ôn. */
function cloze(item: { text: string; examples?: { text: string }[] }) {
  for (const example of item.examples || []) {
    const at = example.text.toLowerCase().indexOf(item.text.toLowerCase());
    if (at < 0) continue;
    const answer = example.text.slice(at, at + item.text.length);
    return {
      text: `${example.text.slice(0, at)}___${example.text.slice(at + answer.length)}`,
      answer,
    };
  }
  return undefined;
}
