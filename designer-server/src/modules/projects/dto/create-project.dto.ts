import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProjectStatus } from '@prisma/client';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  Max,
  Min,
} from 'class-validator';
export class CreateProjectDto {
  @ApiProperty({ example: 'Smart Factory Line' })
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  name: string;

  @ApiPropertyOptional({ example: 'PRJ-FURNACE-01' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, {
    message: 'code may only contain letters, numbers, hyphens and underscores',
  })
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ enum: ProjectStatus, default: ProjectStatus.STOPPED })
  @IsOptional()
  @IsEnum(ProjectStatus)
  status?: ProjectStatus;

  @ApiPropertyOptional({ maxLength: 2048 })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  thumbnailUrl?: string;

  @ApiPropertyOptional({ default: 1920, minimum: 1, maximum: 16384 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(16384)
  screenWidth?: number;

  @ApiPropertyOptional({ default: 1080, minimum: 1, maximum: 16384 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(16384)
  screenHeight?: number;

  @ApiPropertyOptional({ enum: ['light', 'dark'], default: 'light' })
  @IsOptional()
  @IsIn(['light', 'dark'])
  screenTheme?: 'light' | 'dark';

  /** Background of screens without their own colour; empty clears it. */
  @ApiPropertyOptional({ maxLength: 100, example: '#0f172a' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  screenBackground?: string;
}
