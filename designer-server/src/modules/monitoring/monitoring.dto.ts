import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDate,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ALARM_KINDS } from './alarm-evaluator';

export class AlarmDefinitionDto {
  @ApiPropertyOptional({
    description:
      'Id of an existing alarm of the tag (kept); omitted for a new one',
  })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ enum: ALARM_KINDS })
  @IsIn(ALARM_KINDS as unknown as string[])
  kind!: string;

  @IsOptional()
  @IsNumber()
  limit?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  limitText?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  deadband?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3_600_000)
  delayMs?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  priority?: number;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  message!: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

/** Alarm and history settings of one tag (replaces its alarms). */
export class TagMonitoringDto {
  @IsOptional()
  @IsBoolean()
  historyEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  historyDeadband?: number;

  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => AlarmDefinitionDto)
  alarms!: AlarmDefinitionDto[];
}

export class AlarmEventsQueryDto {
  @ApiPropertyOptional({
    description:
      'active: not cleared or not acknowledged; history: all, newest first',
  })
  @IsOptional()
  @IsIn(['active', 'history'])
  view?: 'active' | 'history';

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  limit?: number;
}

export class TagHistoryQueryDto {
  @ApiProperty({ description: 'Comma-separated tag ids (max 20)' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      : value,
  )
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  tagIds!: string[];

  @Type(() => Date)
  @IsDate()
  from!: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(5000)
  maxPoints?: number;

  @ApiPropertyOptional({
    description:
      'true: every stored sample (for export), up to 200 000 per request; maxPoints is ignored',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  raw?: boolean;
}

export class AckAlarmsDto {
  @ApiPropertyOptional({
    description: 'Events to acknowledge; omitted: every unacknowledged event',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  eventIds?: string[];
}
