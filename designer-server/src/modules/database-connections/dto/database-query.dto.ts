import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  DATABASE_QUERY_ERROR_CODES,
  type DatabaseQueryErrorCode,
} from '../query/database-query.service';
import { QUERY_DEFAULT_MAX_ROWS, QUERY_MAX_ROWS } from '../query/query-result';
import { SQL_QUERY_MAX_LENGTH, type SqlGuardReason } from '../query/sql-guard';

export class ExecuteDatabaseQueryDto {
  @ApiProperty({
    maxLength: SQL_QUERY_MAX_LENGTH,
    example:
      'SELECT id, name, created_at FROM batches ORDER BY created_at DESC',
    description:
      'One read-only SELECT (or WITH … SELECT). It runs in a read-only transaction with a timeout.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(SQL_QUERY_MAX_LENGTH)
  query!: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: QUERY_MAX_ROWS,
    default: QUERY_DEFAULT_MAX_ROWS,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(QUERY_MAX_ROWS)
  maxRows?: number;
}

export class DatabaseQueryColumnDto {
  @ApiProperty({ description: 'Unique key of the column in every row object' })
  key!: string;

  @ApiProperty({ description: 'Column name as returned by the database' })
  name!: string;

  @ApiPropertyOptional({
    enum: [
      'number',
      'string',
      'boolean',
      'date',
      'time',
      'datetime',
      'json',
      'binary',
    ],
  })
  type?: string;

  @ApiPropertyOptional({ description: 'Binary column: its cells are null' })
  binary?: boolean;
}

export class DatabaseQueryResponseDto {
  @ApiProperty()
  success!: boolean;

  @ApiProperty({ type: [DatabaseQueryColumnDto] })
  columns!: DatabaseQueryColumnDto[];

  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
    description:
      'Rows keyed by column key; values are string, number, boolean or null',
  })
  rows!: Record<string, string | number | boolean | null>[];

  @ApiProperty()
  rowCount!: number;

  @ApiProperty({ description: 'More rows were available than returned' })
  truncated!: boolean;

  @ApiProperty()
  durationMs!: number;

  @ApiProperty()
  executedAt!: string;

  @ApiPropertyOptional({ enum: DATABASE_QUERY_ERROR_CODES })
  errorCode?: DatabaseQueryErrorCode;

  @ApiPropertyOptional()
  message?: string;

  @ApiPropertyOptional({
    description: 'Designer only: reason or database message of a failure',
  })
  detail?: string;

  @ApiPropertyOptional({
    enum: [
      'EMPTY',
      'TOO_LONG',
      'UNTERMINATED',
      'MULTIPLE_STATEMENTS',
      'NOT_SELECT',
      'FORBIDDEN_KEYWORD',
      'FORBIDDEN_FUNCTION',
    ],
    description: 'Designer only, INVALID_QUERY: which rule refused the query',
  })
  invalidReason?: SqlGuardReason;

  @ApiPropertyOptional({
    description:
      'Designer only, INVALID_QUERY: the refused keyword or function',
  })
  invalidToken?: string;
}
