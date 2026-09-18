import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
export class CreateScreenDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() projectId: string;
  @ApiProperty() @IsString() @MaxLength(150) name: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
  @ApiPropertyOptional({ default: 1920 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(16384)
  width?: number;
  @ApiPropertyOptional({ default: 1080 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(16384)
  height?: number;
}
