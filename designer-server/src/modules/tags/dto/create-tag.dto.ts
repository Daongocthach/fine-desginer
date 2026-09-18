import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
export class CreateTagDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() projectId: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() datasourceId: string;
  @ApiProperty({ example: 'line-speed' })
  @IsString()
  @MaxLength(255)
  externalId: string;
  @ApiProperty() @IsString() @MaxLength(150) name: string;
  @ApiProperty() @IsString() @MaxLength(500) address: string;
  @ApiProperty({ example: 'FLOAT' })
  @IsString()
  @MaxLength(50)
  dataType: string;
  @ApiPropertyOptional({ default: 'READ' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  access?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) unit?: string;
  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
