import { IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateOrderDto {
  @IsIn(['PLUS', 'PRO'])
  planCode: string;

  @IsIn([1, 12])
  months: number;
}

export class ReasonDto {
  @IsString()
  @IsNotEmpty({ message: 'Cần ghi lý do' })
  @MaxLength(500)
  reason: string;
}

export class MatchTransactionDto {
  @IsUUID()
  transactionId: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
