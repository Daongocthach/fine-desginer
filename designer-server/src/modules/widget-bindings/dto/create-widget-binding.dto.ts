import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
export class CreateWidgetBindingDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() widgetId: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() tagId: string;
  @ApiProperty() @IsString() @MaxLength(100) property: string;
  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  transform?: Record<string, unknown>;
}
