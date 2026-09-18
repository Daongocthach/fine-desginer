import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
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
  @ApiPropertyOptional({ enum: ['READ', 'WRITE', 'TWO_WAY'] })
  @IsOptional()
  @IsIn(['READ', 'WRITE', 'TWO_WAY'])
  bindingType?: 'READ' | 'WRITE' | 'TWO_WAY';
  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  transform?: Record<string, unknown>;
}
