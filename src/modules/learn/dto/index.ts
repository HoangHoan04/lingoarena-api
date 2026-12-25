import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Answer } from '../../exercise/core';

export class EnrollCourseDto {
  @IsUUID()
  courseId: string;

  @IsOptional()
  @IsIn(['DAILY', 'WORK', 'EXAM', 'TRAVEL'])
  goal?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  examCode?: string;

  @IsOptional()
  @IsIn([10, 20, 30, 50])
  dailyGoalXp?: number;
}

export class StartSessionV2Dto {
  @IsIn(['LESSON', 'UNIT_TEST', 'JUMP', 'REVIEW', 'ITEMS'])
  type: string;

  @IsOptional()
  @IsUUID()
  lessonId?: string;

  @IsOptional()
  @IsUUID()
  unitId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsUUID(undefined, { each: true })
  itemIds?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;

  @IsOptional()
  @IsBoolean()
  hideListening?: boolean;

  @IsOptional()
  @IsBoolean()
  hideSpeaking?: boolean;
}

export class AnswerEventDto {
  @IsUUID()
  clientId: string;

  @IsUUID()
  exerciseId: string;

  @IsObject()
  answer: Answer;

  @IsOptional()
  @IsBoolean()
  correct?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  durationMs?: number;

  @IsOptional()
  @IsBoolean()
  hintUsed?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  attempt?: number;
}

export class SessionEventsDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AnswerEventDto)
  events: AnswerEventDto[];
}

export class CompleteSessionDto {
  @IsInt()
  @Min(0)
  durationMs: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AnswerEventDto)
  events?: AnswerEventDto[];
}

export class PlacementAnswerDto {
  @IsUUID()
  exerciseId: string;

  @IsObject()
  answer: Answer;

  @IsOptional()
  @IsInt()
  durationMs?: number;
}

export class AcceptPlacementDto {
  @IsIn(['RESULT', 'BEGINNING'])
  startFrom: string;
}

export class CompleteStoryDto {
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  answers: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  durationMs?: number;
}

export class StoryFilterDto {
  language?: string;
  level?: string;
  fit?: boolean;
}

export class ReportExerciseDto {
  @IsIn(['SHOULD_BE_CORRECT', 'UNNATURAL', 'AUDIO', 'OTHER'])
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsOptional()
  @IsObject()
  answer?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  sessionId?: string;
}
