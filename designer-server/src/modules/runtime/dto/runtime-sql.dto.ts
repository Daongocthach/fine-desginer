import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsString, Length, Max, Min } from 'class-validator';
import { RuntimeColumnSchemaDto } from './runtime-data.dto';

export class RuntimeSchemaTableDto {
  @ApiProperty() name: string;
  @ApiProperty() rowCount: number;
  @ApiProperty({ type: [RuntimeColumnSchemaDto] })
  columns: RuntimeColumnSchemaDto[];
}
export class RuntimeSchemaDto {
  @ApiProperty({ type: [RuntimeSchemaTableDto] })
  tables: RuntimeSchemaTableDto[];
}
export class RuntimeSqlRequestDto {
  @ApiProperty({ minLength: 1, maxLength: 100_000 })
  @IsString()
  @Length(1, 100_000)
  sql: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 1000, default: 1000 })
  @IsInt()
  @Min(1)
  @Max(1000)
  maxRows = 1000;
}
export class RuntimeSqlResultDto {
  @ApiProperty() index: number;
  @ApiProperty() startLine: number;
  @ApiProperty() statement: string;
  @ApiProperty({ type: [String] }) columns: string[];
  @ApiProperty({ type: 'array', items: { type: 'array', items: {} } })
  rows: unknown[][];
  @ApiProperty() truncated: boolean;
  @ApiProperty({ type: Number, nullable: true }) changes: number | null;
  @ApiProperty({ type: Number, nullable: true }) lastInsertRowid: number | null;
  @ApiProperty() durationMs: number;
}
export class RuntimeSqlResponseDto {
  @ApiProperty() durationMs: number;
  @ApiProperty({ type: [RuntimeSqlResultDto] }) results: RuntimeSqlResultDto[];
}
