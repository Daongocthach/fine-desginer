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
