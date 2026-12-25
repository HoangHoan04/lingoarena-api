import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Matches,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

/** 4 MB base64, khoảng 90 giây WAV 16 kHz. */
const MAX_AUDIO = 4 * 1024 * 1024;

class VoiceDto {
  @IsOptional()
  @IsString()
  @MaxLength(MAX_AUDIO)
  audioBase64?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  mimeType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  transcript?: string;
}

export class GradeExerciseDto extends VoiceDto {
  @IsUUID()
  sessionId: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  text?: string;
}

export class ExplainExerciseDto {
  @IsUUID()
  sessionId: string;

  @IsOptional()
  @IsObject()
  answer?: Record<string, any>;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  question?: string;
}

export class AssessPronunciationDto extends VoiceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  text: string;

  @IsIn(['en', 'zh-Hans'])
  lang: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(600000)
  durationMs?: number;

  @IsOptional()
  @IsBoolean()
  keepRecording?: boolean;
}

export class CreateWritingDto {
  @IsIn(['en', 'zh-Hans'])
  language: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  promptTitle: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  promptText: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  examCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  taskType?: string;

  @IsOptional()
  @IsUUID()
  assessmentId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(8000)
  content: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2000)
  minWords?: number;
}

export class DisputeWritingDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  note: string;
}

export class SentenceCheckDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  source: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sample?: string[];

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  answer: string;

  @IsIn(['en', 'zh-Hans'])
  language: string;
}

class PageContextDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  path?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;
}

export class AssistantMessageDto {
  @IsString()
  @Matches(/\S/, { message: 'Nội dung không được để trống' })
  @MaxLength(2000)
  content: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => PageContextDto)
  context?: PageContextDto;
}

export class RateMessageDto {
  @ValidateIf((dto: RateMessageDto) => dto.rating !== null)
  @IsIn(['UP', 'DOWN'])
  rating: 'UP' | 'DOWN' | null;
}
