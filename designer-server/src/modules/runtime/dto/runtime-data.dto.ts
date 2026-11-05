import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RuntimeDataQueryDto {
  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  offset = 0;

  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit = 50;
}

export class RuntimeBackupDto {
  @ApiProperty({ example: 'runtime-20261104-090000.db' }) fileName: string;
  @ApiProperty() sizeBytes: number;
  @ApiProperty({ format: 'date-time' }) createdAt: string;
}

export class RuntimeTableInfoDto {
  @ApiProperty() name: string;
  @ApiProperty() rowCount: number;
}

export class RuntimeDataInfoDto {
  @ApiProperty() exists: boolean;
  @ApiProperty({ enum: ['runtime.db'] }) fileName: 'runtime.db';
  @ApiProperty() sizeBytes: number;
  @ApiProperty() walSizeBytes: number;
  @ApiProperty() schemaVersion: number;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  createdAt: string | null;
  @ApiProperty({ type: [RuntimeTableInfoDto] }) tables: RuntimeTableInfoDto[];
  @ApiProperty({ type: [RuntimeBackupDto] }) backups: RuntimeBackupDto[];
}

export class RuntimeDataRowsDto {
  @ApiProperty({ type: [String] }) columns: string[];
  @ApiProperty({ type: 'array', items: { type: 'array', items: {} } })
  rows: unknown[][];
  @ApiProperty() total: number;
}
