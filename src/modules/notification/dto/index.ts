import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';
import { NOTIFICATION_CHANNELS, NOTIFICATION_GROUPS } from '../helpers';

export class FilterNotificationDto {
  @ApiPropertyOptional({ description: 'Trạng thái đã xóa' })
  @IsOptional()
  isDeleted?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  unreadOnly?: boolean;

  @ApiPropertyOptional({ description: 'Chỉ thông báo chưa đọc' })
  @IsOptional()
  @IsBoolean()
  isUnread?: boolean;

  @ApiPropertyOptional({ enum: Object.keys(NOTIFICATION_GROUPS) })
  @IsOptional()
  @IsIn(Object.keys(NOTIFICATION_GROUPS))
  group?: string;
}

export class UpsertNotificationPreferenceDto {
  @ApiProperty({ enum: NOTIFICATION_CHANNELS })
  @IsIn(NOTIFICATION_CHANNELS)
  channel: string;

  @ApiProperty({ example: 'grading', description: 'Nhóm hoặc loại thông báo' })
  @IsString()
  @Matches(/^[a-z][a-z_]{1,49}$/i)
  eventType: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class UpsertNotificationPreferencesDto {
  @ApiProperty({ type: [UpsertNotificationPreferenceDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpsertNotificationPreferenceDto)
  items: UpsertNotificationPreferenceDto[];
}
