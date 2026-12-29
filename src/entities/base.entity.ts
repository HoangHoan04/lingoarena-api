import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { IsUUID } from 'class-validator';
import {
  Column,
  CreateDateColumn,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';

export class PrimaryBaseEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  @IsUUID(4)
  id?: string;

  @Index()
  @ApiProperty()
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ApiPropertyOptional()
  @Column({ type: 'varchar', nullable: true })
  createdBy?: string;

  @ApiPropertyOptional()
  @UpdateDateColumn({ type: 'timestamptz', nullable: true })
  updatedAt?: Date;

  @ApiPropertyOptional()
  @Column({ type: 'varchar', nullable: true })
  updatedBy?: string;

  @ApiPropertyOptional()
  @Column({ type: 'timestamptz', nullable: true })
  deletedAt?: Date;

  @ApiPropertyOptional()
  @Column({ type: 'varchar', nullable: true })
  deletedBy?: string;

  @ApiProperty()
  @Column({ type: 'boolean', default: false })
  isDeleted?: boolean;

  @Exclude()
  @VersionColumn({ default: 0 })
  version?: number;
}

/** Nội dung nạp theo lô: ghi nguồn, giấy phép và mã lô trên từng dòng để gỡ được cả nhóm. */
export class ContentBaseEntity extends PrimaryBaseEntity {
  @ApiPropertyOptional({ description: 'Nguồn nội dung' })
  @Column({ type: 'varchar', length: 255, nullable: true })
  source?: string;

  @ApiPropertyOptional({ description: 'Giấy phép của nguồn' })
  @Column({ type: 'varchar', length: 100, nullable: true })
  license?: string;

  @ApiPropertyOptional({ description: 'Mã lô nội dung, null nếu nhập tay' })
  @Index()
  @Column({ type: 'varchar', length: 100, nullable: true })
  batchCode?: string;
}
