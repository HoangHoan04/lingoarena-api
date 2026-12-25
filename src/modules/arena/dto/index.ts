import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { BOT_LEVELS, BotLevel } from '../helpers/arena.rules';

export class CreateArenaChallengeDto {
  @ApiProperty()
  @IsUUID()
  opponentUserId: string;

  @ApiPropertyOptional({ description: 'Node cấu trúc cấp SKILL' })
  @IsOptional()
  @IsUUID()
  examStructureId?: string;

  @ApiPropertyOptional({ description: 'Alias cũ — map sang examStructureId' })
  @IsOptional()
  @IsUUID()
  examSkillId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  message?: string;
}

export class FilterArenaDto {
  @ApiPropertyOptional({ description: 'Trạng thái đã xóa' })
  @IsOptional()
  isDeleted?: boolean;

  @ApiPropertyOptional({ description: 'Trạng thái trận đấu' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ description: 'Node cấu trúc cấp SKILL' })
  @IsOptional()
  @IsUUID()
  examStructureId?: string;

  @ApiPropertyOptional({ description: 'Alias cũ — map sang examStructureId' })
  @IsOptional()
  @IsUUID()
  examSkillId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  matchMode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  examTypeId?: string;
}

export class QueueArenaDto {
  @ApiPropertyOptional({ description: 'Node cấu trúc cấp SKILL' })
  @IsOptional()
  @IsUUID()
  examStructureId?: string;

  @ApiPropertyOptional({ description: 'Alias cũ — map sang examStructureId' })
  @IsOptional()
  @IsUUID()
  examSkillId?: string;

  @ApiPropertyOptional({ default: 'RANKED' })
  @IsOptional()
  @IsString()
  matchMode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  taxonomyId?: string;
}

export class PracticeMatchDto {
  @ApiPropertyOptional({ description: 'Node cấu trúc cấp SKILL' })
  @IsOptional()
  @IsUUID()
  examStructureId?: string;

  @ApiPropertyOptional({ description: 'Alias cũ — map sang examStructureId' })
  @IsOptional()
  @IsUUID()
  examSkillId?: string;

  @ApiPropertyOptional({ default: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  questionCount?: number;

  @ApiPropertyOptional({ enum: Object.keys(BOT_LEVELS), default: 'MEDIUM' })
  @IsOptional()
  @IsIn(Object.keys(BOT_LEVELS))
  difficulty?: BotLevel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  taxonomyId?: string;
}

export class CreateArenaRoomDto {
  @ApiPropertyOptional({ description: 'Node cấu trúc cấp SKILL' })
  @IsOptional()
  @IsUUID()
  examStructureId?: string;

  @ApiPropertyOptional({ description: 'Alias của examStructureId' })
  @IsOptional()
  @IsUUID()
  examSkillId?: string;
}

export class JoinArenaRoomDto {
  @ApiProperty({ description: 'Mã phòng 6 số' })
  @Matches(/^\d{6}$/, { message: 'Mã phòng gồm 6 chữ số' })
  code: string;
}

export class RespondChallengeDto {
  @ApiProperty()
  @IsBoolean()
  accept: boolean;
}

export class SubmitArenaAnswerDto {
  @ApiProperty()
  @IsUUID()
  arenaMatchQuestionId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  answerJson?: Record<string, unknown>;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  timeTakenMs?: number;
}
