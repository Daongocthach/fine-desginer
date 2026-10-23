import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

/** One action of the chain of a screen or project event. */
export class EventHandlerDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Kept when given (PUT); generated otherwise',
  })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({
    example: 'TIMER',
    description:
      'Screen: SCREEN_OPEN, SCREEN_CLOSE, TIMER. Project: RUNTIME_START, TAG_CHANGE.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  event: string;

  @ApiProperty({
    example: 'RUN_SCRIPT',
    description:
      'NAVIGATE_SCREEN, OPEN_POPUP, CLOSE_POPUP, WRITE_TAG, RUN_SCRIPT, LOGIN, LOGOUT, REGISTER, MANAGE_ACCOUNTS',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  action: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  target?: string;

  @ApiPropertyOptional({
    type: Object,
    description:
      'RUN_SCRIPT: { assetId, function, args? }; TIMER: { intervalMs }; TAG_CHANGE: { tagIds }',
  })
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;

  @ApiPropertyOptional({ minimum: 0, maximum: 1000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;
}

export class CreateEventHandlerDto extends EventHandlerDto {
  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'Screen of the handler; null or missing for a project handler',
  })
  @IsOptional()
  @ValidateIf((dto: CreateEventHandlerDto) => dto.screenId !== null)
  @IsUUID()
  screenId?: string | null;
}

/** Replaces every handler of one scope (a screen, or the project when `screenId` is null). */
export class ReplaceEventHandlersDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((dto: ReplaceEventHandlersDto) => dto.screenId !== null)
  @IsUUID()
  screenId?: string | null;

  @ApiProperty({ type: [EventHandlerDto] })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => EventHandlerDto)
  handlers: EventHandlerDto[];
}
