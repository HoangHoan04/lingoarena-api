import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class AcceptDto {
  @IsBoolean()
  accept: boolean;
}

export class PairInviteDto {
  @IsUUID()
  friendUserId: string;
}

export class FriendRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(20)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  username?: string;
}

export class ShopItemDto {
  @IsIn(['STREAK_FREEZE', 'XP_BOOST', 'AVATAR_FRAME', 'APP_ICON'])
  code: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  variant?: string;
}

export class GameResultDto {
  @IsUUID()
  clientId: string;

  @IsInt()
  @Min(0)
  @Max(1_000_000)
  score: number;

  @IsInt()
  @Min(0)
  @Max(1000)
  correct: number;

  @IsInt()
  @Min(1)
  @Max(1000)
  total: number;

  @IsInt()
  @Min(0)
  @Max(7200)
  durationSeconds: number;
}
