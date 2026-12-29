import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { enumData } from '~/common/enums/base.enum';
import { ApiException, BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { AiService } from '../../ai/service';
import { readImportAnswer } from '../../question/helpers/import-answer';
import { normalizeHeadword } from '../../vocabulary/helpers/vocab.helper';
import { DraftQuestionsDto, DraftWordsDto } from '../dto/bulk-draft.dto';

const Q = enumData.QUESTION_TYPE_CODE;
const LETTERS = ['A', 'B', 'C', 'D'];
const POS = Object.values(enumData.PART_OF_SPEECH).map(item => item.code as string);

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Đổi chỗ các phương án, vì AI hay đặt đáp án đúng ở đầu. */
export function shuffleOptions<T>(list: T[], random = Math.random): T[] {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

/** Sinh từ vựng và câu hỏi nháp. Không lưu gì: người soạn xem, sửa trong bảng rồi mới nhập. */
@Injectable()
export class BulkDraftService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly ai: AiService,
  ) {}

  status() {
    return { available: this.ai.available };
  }

  /** Những từ trong danh sách đã có trong ngân hàng, kèm từ loại và nghĩa. */
  async existing(headwords: string[]) {
    const keys = [...new Set(headwords.map(normalizeHeadword).filter(Boolean))];
    if (!keys.length) return [];
    return this.ds.query(
      `SELECT headword, "normalizedWord" AS key, "partOfSpeech", "meaningVi" FROM vocabularies
        WHERE "isDeleted" = false AND "normalizedWord" = ANY($1)`,
      [keys],
    ) as Promise<{ headword: string; key: string; partOfSpeech: string; meaningVi: string }[]>;
  }

  private async ask(
    feature: string,
    count: number,
    tokensEach: number,
    user: UserDto,
    values: Record<string, unknown>,
  ): Promise<Record<string, any>[]> {
    if (!this.ai.available) {
      throw new ApiException('Máy chủ chưa cấu hình AI', HttpStatus.SERVICE_UNAVAILABLE, {
        code: 'AI_UNAVAILABLE',
      });
    }
    const result = await this.ai.json({
      feature,
      userId: user.id,
      maxTokens: 400 + count * tokensEach,
      temperature: 0.7,
      timeoutMs: 90000,
      values: { ...values, count },
    });
    const list = Array.isArray(result?.items) ? result.items : [];
    const rows = list.filter((item: any) => item && typeof item === 'object').slice(0, count);
    if (!rows.length) throw new BusinessException('AI chưa trả về nháp nào, bạn thử lại nhé');
    return rows;
  }

  async words(dto: DraftWordsDto, user: UserDto) {
    const rows = await this.ask('draft_words', dto.count, 200, user, {
      topic: dto.topic,
      level: dto.level,
      note: dto.note,
      pos: POS.join(', '),
      avoid: (dto.avoid || []).join(', '),
    });
    const seen = new Set((dto.avoid || []).map(normalizeHeadword));
    const items = rows
      .map(row => {
        const pos = text(row.partOfSpeech).toLowerCase();
        return {
          headword: text(row.headword),
          partOfSpeech: POS.includes(pos) ? pos : '',
          meaningVi: text(row.meaningVi),
          definitionEn: text(row.definitionEn),
          ipaUs: text(row.ipaUs),
          ipaUk: text(row.ipaUk),
          exampleEn: text(row.exampleEn),
          exampleVi: text(row.exampleVi),
          cefrLevel: dto.level,
        };
      })
      .filter(row => {
        const key = normalizeHeadword(row.headword);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    const known = new Set(
      (await this.existing(items.map(row => row.headword))).map(row => row.key),
    );
    const fresh = items.filter(row => !known.has(normalizeHeadword(row.headword)));
    return { items: fresh, skipped: rows.length - fresh.length };
  }

  async questions(dto: DraftQuestionsDto, user: UserDto) {
    const rows = await this.ask('draft_questions', dto.count, 260, user, {
      topic: dto.topic,
      level: dto.level,
      note: dto.note,
      type: enumData.QUESTION_TYPE_CODE[dto.questionType].name,
      shape: SHAPES[dto.questionType],
      avoid: (dto.avoid || []).map(item => item.slice(0, 120)).join(' | '),
    });
    const seen = new Set((dto.avoid || []).map(item => item.trim().toLowerCase()));
    const items = rows.flatMap(row => {
      const prompt = text(row.prompt);
      if (!prompt || seen.has(prompt.toLowerCase())) return [];
      const choice =
        dto.questionType === Q.SINGLE_CHOICE.code || dto.questionType === Q.MULTI_CHOICE.code;
      const options = choice
        ? shuffleOptions(
            (Array.isArray(row.options) ? row.options : [])
              .map((item: any) => ({
                content: text(item?.text),
                isCorrect: item?.correct === true,
              }))
              .filter((item: { content: string }) => item.content)
              .slice(0, LETTERS.length),
          )
        : [];
      const correctKeys = choice
        ? options.flatMap((item, i) => (item.isCorrect ? [LETTERS[i]] : [])).join(',')
        : text(row.answer);
      try {
        readImportAnswer(dto.questionType, correctKeys, prompt, options);
      } catch {
        return []; // Câu hỏng đáp án thì bỏ, không đưa cho người soạn.
      }
      seen.add(prompt.toLowerCase());
      return [
        {
          questionType: dto.questionType,
          prompt,
          ...Object.fromEntries(
            LETTERS.map((key, i) => [`option${key}`, options[i]?.content || '']),
          ),
          correctKeys,
          explanation: text(row.explanation),
          cefrLevel: dto.level,
        },
      ];
    });
    return { items, skipped: rows.length - items.length };
  }
}

const SHAPES: Record<string, string> = {
  SINGLE_CHOICE:
    '{"prompt": string, "options": [{"text": string, "correct": boolean}] gồm 4 phương án và đúng một phương án correct, "explanation": string}',
  MULTI_CHOICE:
    '{"prompt": string, "options": [{"text": string, "correct": boolean}] gồm 4 phương án và ít nhất hai phương án correct, "explanation": string}',
  TRUE_FALSE_NG:
    '{"prompt": string gồm một đoạn ngắn rồi một nhận định, "answer": "True" hoặc "False" hoặc "NG", "explanation": string}',
  FILL_BLANK:
    '{"prompt": string có đúng một ô trống viết là ___, "answer": string, các cách viết được chấp nhận cách nhau bằng dấu /, "explanation": string}',
};
