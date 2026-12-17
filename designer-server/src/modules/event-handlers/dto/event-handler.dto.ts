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
  ValidateNested,
} from 'class-validator';

/** One action of the chain of a screen event. */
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
      'SCREEN_OPEN, SCREEN_CLOSE, TIMER, CONNECTION_LOST, CONNECTION_RESTORED, ALARM_RAISED, ALARM_CLEARED',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  event: string;

  @ApiProperty({
    example: 'RUN_SCRIPT',
    description:
      'NAVIGATE_SCREEN, OPEN_POPUP, CLOSE_POPUP, WRITE_TAG, RUN_SCRIPT, ACK_ALARMS, NOTIFY, SET_LANGUAGE, FOCUS_3D',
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
      'RUN_SCRIPT: { assetId, function, args? }; WRITE_TAG: { mode (set|toggle|increment|bit-set|bit-clear|bit-toggle), value?, bit? }; ACK_ALARMS: { alarmIds? }; NOTIFY: { message, tone? }; SET_LANGUAGE: { locale }; FOCUS_3D: { partKey? | view?: "home", distance?, duration? }; TIMER: { intervalMs }; ALARM_RAISED/ALARM_CLEARED: { alarmIds? }',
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
  @ApiProperty({ format: 'uuid', description: 'Screen of the handler' })
  @IsUUID()
  screenId: string;
}

/** Replaces every handler of one screen. */
export class ReplaceEventHandlersDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  screenId: string;

  @ApiProperty({ type: [EventHandlerDto] })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => EventHandlerDto)
  handlers: EventHandlerDto[];
}
