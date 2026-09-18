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
  @ApiPropertyOptional({
    description: 'Target screen ID, tag ID or popup ID depending on action',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  target?: string;
  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}
