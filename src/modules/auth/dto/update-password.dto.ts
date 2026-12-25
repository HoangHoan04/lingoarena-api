import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdatePasswordDto {
  @ApiProperty({ description: 'Mật khẩu hiện tại' })
  @IsNotEmpty({ message: 'Mật khẩu hiện tại không được để trống' })
  @IsString()
  currentPassword: string;

  @ApiProperty({ description: 'Mật khẩu mới' })
  @IsNotEmpty({ message: 'Mật khẩu mới không được để trống' })
  @MinLength(6, { message: 'Mật khẩu mới tối thiểu 6 ký tự' })
  @IsString()
  newPassword: string;
}

export class AdminForgotPasswordDto {
  @ApiProperty({ description: 'Email tài khoản quản trị' })
  @IsEmail({}, { message: 'Email không đúng' })
  email: string;
}

export class AdminResetPasswordDto {
  @ApiProperty({ description: 'Mã trong liên kết gửi qua email' })
  @IsNotEmpty({ message: 'Thiếu mã trong liên kết' })
  @IsString()
  token: string;

  @ApiProperty({ description: 'Mật khẩu mới' })
  @MinLength(8, { message: 'Mật khẩu mới tối thiểu 8 ký tự' })
  @MaxLength(72, { message: 'Mật khẩu tối đa 72 ký tự' })
  @IsString()
  newPassword: string;
}
