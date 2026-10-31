import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DATABASE_TYPES,
  DatabaseTestErrorCode,
  DatabaseType,
} from '../database-connections.constants';

export class DatabaseConnectionResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  projectId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: DATABASE_TYPES })
  type!: DatabaseType;

  @ApiProperty()
  host!: string;

  @ApiProperty()
  port!: number;

  @ApiProperty()
  databaseName!: string;

  @ApiProperty()
  username!: string;

  @ApiProperty()
  tlsEnabled!: boolean;

  @ApiProperty()
  tlsVerifyCertificate!: boolean;

  @ApiProperty()
  connectTimeoutMs!: number;

  @ApiProperty({ default: true })
  hasPassword!: boolean;

  @ApiPropertyOptional({ enum: ['SUCCESS', 'FAILED'], nullable: true })
  lastTestStatus!: 'SUCCESS' | 'FAILED' | null;

  @ApiPropertyOptional({ nullable: true })
  lastTestedAt!: string | null;

  @ApiPropertyOptional({ nullable: true })
  lastTestDurationMs!: number | null;

  @ApiPropertyOptional({ nullable: true })
  lastTestErrorCode!: DatabaseTestErrorCode | null;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class DatabaseConnectionListResponseDto {
  @ApiProperty({ type: [DatabaseConnectionResponseDto] })
  items!: DatabaseConnectionResponseDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  offset!: number;

  @ApiProperty()
  limit!: number;
}

export class DatabaseConnectionTestResponseDto {
  @ApiProperty()
  success!: boolean;

  @ApiProperty()
  testedAt!: string;

  @ApiProperty()
  durationMs!: number;

  @ApiPropertyOptional()
  errorCode?: DatabaseTestErrorCode;

  @ApiProperty()
  message!: string;
}

export class DatabaseSchemaColumnDto {
  @ApiProperty()
  name!: string;

  @ApiProperty({ description: 'Data type as information_schema reports it' })
  dataType!: string;

  @ApiProperty()
  nullable!: boolean;
}

export class DatabaseSchemaTableDto {
  @ApiProperty({
    description: 'Schema (PostgreSQL, SQL Server) or database (MySQL)',
  })
  schema!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: ['TABLE', 'VIEW'] })
  kind!: 'TABLE' | 'VIEW';

  @ApiProperty({ type: [DatabaseSchemaColumnDto] })
  columns!: DatabaseSchemaColumnDto[];
}

export class DatabaseSchemaResponseDto {
  @ApiProperty()
  success!: boolean;

  @ApiProperty()
  durationMs!: number;

  @ApiProperty({ type: [DatabaseSchemaTableDto] })
  tables!: DatabaseSchemaTableDto[];

  @ApiProperty({
    description: 'The column limit was reached; the list is incomplete',
  })
  truncated!: boolean;

  @ApiPropertyOptional()
  errorCode?: DatabaseTestErrorCode;

  @ApiProperty()
  message!: string;
}

export class DatabaseListResponseDto {
  @ApiProperty()
  success!: boolean;

  @ApiProperty()
  durationMs!: number;

  @ApiProperty({ type: [String] })
  databases!: string[];

  @ApiPropertyOptional()
  errorCode?: DatabaseTestErrorCode;

  @ApiProperty()
  message!: string;
}
