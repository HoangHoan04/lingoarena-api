import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { enumData } from '~/common/enums/base.enum';

export class CreateClassroomDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  nameEn?: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  @MaxLength(20)
  code: string;

  @ApiProperty()
  @IsUUID()
  teacherUserId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  capacity?: number;

  @ApiPropertyOptional({ default: enumData.CLASSROOM_STATUS.ACTIVE.code })
  @IsOptional()
  @IsString()
  status?: string;
}

export class UpdateClassroomDto extends CreateClassroomDto {}

export class FilterClassroomDto {
  @ApiPropertyOptional()
  @IsOptional()
  isDeleted?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  keyword?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  teacherUserId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  organizationId?: string;
}

export class CreateClassroomMemberDto {
  @ApiProperty()
  @IsUUID()
  classroomId: string;

  @ApiProperty()
  @IsUUID()
  userId: string;

  /** Không còn dùng: bảng classroom_members không có cột roleId. Giữ để client cũ không lỗi validate. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  roleId?: string;
}

export class CreateAssignmentDto {
  @ApiProperty()
  @IsUUID()
  classroomId: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  titleEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descriptionEn?: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  assignmentType: string;

  @ApiPropertyOptional({ description: 'Bắt buộc, trừ loại custom_task' })
  @IsOptional()
  @IsUUID()
  resourceId?: string;

  @ApiProperty()
  @IsDateString()
  dueAt: string;

  @ApiPropertyOptional({ default: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  maxScore?: number;
}

export class JoinClassroomDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  code: string;
}

export class SubmitAssignmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assessmentAttemptId?: string;

  @ApiPropertyOptional({ description: 'Alias cũ — map sang assessmentAttemptId' })
  @IsOptional()
  @IsUUID()
  attemptId?: string;

  @ApiPropertyOptional({ description: 'Bài làm dạng chữ' })
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  contentText?: string;

  @ApiPropertyOptional({ description: 'File bài nộp (N file)' })
  @IsOptional()
  @IsUUID('4', { each: true })
  mediaAssetIds?: string[];
}

export class AnnouncementDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  title: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(5000)
  content: string;
}

export class TeachAssignmentDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiProperty({ description: 'learn_unit | assessment | writing | speaking | custom_task' })
  @IsString()
  assignmentType: string;

  @IsOptional()
  @IsUUID()
  resourceId?: string;

  @IsDateString()
  dueAt: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(1000)
  maxScore?: number;

  @IsOptional()
  @IsBoolean()
  allowLate?: boolean;

  @ApiPropertyOptional({ description: 'Bỏ trống là giao cả lớp' })
  @IsOptional()
  @IsUUID(undefined, { each: true })
  userIds?: string[];
}

export class GradeCriterionDto {
  @IsString()
  @MaxLength(100)
  name: string;

  @IsNumber()
  @Min(0)
  score: number;

  @IsNumber()
  @Min(0)
  max: number;
}

export class GradeSubmissionDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  score: number;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  feedback?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GradeCriterionDto)
  criteria?: GradeCriterionDto[];
}

export class RemindDto {
  @IsUUID()
  userId: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;
}

export class SyllabusItemDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(200)
  week: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  topic: string;

  @ApiProperty({ enum: ['done', 'current', 'upcoming'] })
  @IsIn(['done', 'current', 'upcoming'])
  status: 'done' | 'current' | 'upcoming';
}

/** Trường không gửi thì giữ nguyên; gửi null để xóa. */
export class ClassroomSettingsDto {
  @ApiPropertyOptional({ description: 'Cho học viên xem bảng xếp hạng của lớp' })
  @IsOptional()
  @IsBoolean()
  showRanking?: boolean;

  @ApiPropertyOptional({ description: 'Link phòng học trực tuyến, bắt buộc https' })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(1000)
  meetingLink?: string | null;

  @ApiPropertyOptional({ description: 'Lịch học, ví dụ "Thứ Ba và thứ Năm, 19:30"' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  schedule?: string | null;

  @ApiPropertyOptional({ type: [SyllabusItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SyllabusItemDto)
  syllabus?: SyllabusItemDto[] | null;
}
