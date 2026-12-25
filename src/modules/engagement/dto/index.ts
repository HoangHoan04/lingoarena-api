import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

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
