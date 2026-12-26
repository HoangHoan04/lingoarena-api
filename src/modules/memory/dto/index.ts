import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class ReviewAnswerDto {
  @IsUUID()
  cardId: string;

  @IsIn(['AGAIN', 'HARD', 'GOOD', 'EASY'])
  rating: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  durationMs?: number;

  @IsOptional()
  @IsUUID()
  clientId?: string;
}

export class FinishReviewDto {
  @IsOptional()
  @IsInt()
  reviewed?: number;

  @IsOptional()
  @IsInt()
  correct?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  durationMs?: number;
}

export class AddReviewItemDto {
  @IsUUID()
  itemId: string;
}

export class ReviewItemFilterDto {
  kind?: string;
  state?: string;
  keyword?: string;
}

export class CustomWordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  word: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  meaningVi: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  example?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  exampleTranslation?: string;
}
