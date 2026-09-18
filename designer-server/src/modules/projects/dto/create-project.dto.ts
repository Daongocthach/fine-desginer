import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class CreateProjectDto {
  @ApiProperty({ example: 'Smart Factory Line' })
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  name: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}
