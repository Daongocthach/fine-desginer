import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsObject,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
export class CreateTagDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() projectId: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() datasourceId: string;
  @ApiProperty({ example: 'line-speed' })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  externalId: string;
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  name: string;
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  address: string;
  @ApiProperty({ example: 'FLOAT' })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  dataType: string;
  @ApiPropertyOptional({ default: 'READ' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @IsIn(['READ', 'WRITE', 'READ_WRITE'])
  @MaxLength(50)
  access?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  unit?: string;
  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
