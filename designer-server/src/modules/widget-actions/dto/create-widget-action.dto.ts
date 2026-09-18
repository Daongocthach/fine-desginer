import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
export class CreateWidgetActionDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() widgetId: string;
  @ApiProperty({ example: 'click' }) @IsString() @MaxLength(100) event: string;
  @ApiProperty({ example: 'navigate' })
  @IsString()
  @MaxLength(100)
  action: string;
  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}
