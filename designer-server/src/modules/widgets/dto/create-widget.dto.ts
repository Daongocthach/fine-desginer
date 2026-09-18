import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
export class CreateWidgetDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() screenId: string;
  @ApiProperty() @IsString() @MaxLength(150) name: string;
  @ApiProperty({ example: 'GAUGE' }) @IsString() @MaxLength(50) type: string;
  @ApiProperty({
    type: Object,
    example: { x: 0, y: 0, width: 200, height: 200 },
  })
  @IsObject()
  position: Record<string, unknown>;
  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}
