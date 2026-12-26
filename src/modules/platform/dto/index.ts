import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class ProductEventDto {
  @IsString()
  @MaxLength(50)
  name: string;

  @IsOptional()
  @IsString()
  anonId?: string;

  @IsOptional()
  @IsObject()
  props?: Record<string, any>;
}

export class TrackEventsDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProductEventDto)
  events: ProductEventDto[];
}

export class PushSubscriptionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  endpoint: string;

  @IsOptional()
  @IsObject()
  keys?: Record<string, string>;
}

export class UpdateUserSettingsDto {
  @IsOptional()
  @IsObject()
  learning?: Record<string, any>;

  @IsOptional()
  @IsObject()
  display?: Record<string, any>;

  @IsOptional()
  @IsObject()
  listening?: Record<string, any>;

  @IsOptional()
  @IsObject()
  reminder?: Record<string, any>;

  @IsOptional()
  @IsObject()
  privacy?: Record<string, any>;
}
