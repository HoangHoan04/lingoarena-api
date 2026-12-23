import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class DeleteAccountDto {
  @ApiPropertyOptional({ description: 'Mật khẩu hiện tại (bắt buộc với tài khoản có mật khẩu)' })
  @IsOptional()
  @IsString()
  password?: string;

  @ApiProperty({ description: 'Gõ lại email tài khoản để xác nhận' })
  @IsNotEmpty({ message: 'Vui lòng nhập email để xác nhận xoá tài khoản' })
  @IsString()
  confirmEmail: string;
}
