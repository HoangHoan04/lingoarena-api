import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { enumData } from '~/common/enums/base.enum';

const LEVELS = Object.values(enumData.CEFR_LEVEL).map(item => item.code);
export const DRAFT_QUESTION_TYPES = [
  'SINGLE_CHOICE',
  'MULTI_CHOICE',
  'TRUE_FALSE_NG',
  'FILL_BLANK',
] as const;

class DraftBase {
  @IsString()
  @MaxLength(200)
  topic: string;

  @IsIn(LEVELS)
  level: string;

  /** Gọi nhiều lần, mỗi lần một ít, để người soạn thấy nháp hiện dần. */
  @IsInt()
  @Min(1)
  @Max(10)
  count: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  /** Những mục đã có trong bảng, để không sinh trùng. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  avoid?: string[];
}

export class DraftWordsDto extends DraftBase {}

export class DraftQuestionsDto extends DraftBase {
  @IsIn(DRAFT_QUESTION_TYPES)
  questionType: (typeof DRAFT_QUESTION_TYPES)[number];
}

export class ExistingWordsDto {
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  headwords: string[];
}
