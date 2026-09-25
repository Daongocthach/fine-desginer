import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateRoleDto {
  @ApiProperty({ example: 'SUPERVISOR' })
  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]*$/, {
    message:
      'code must contain only uppercase letters, numbers and underscores',
  })
  @MaxLength(50)
  code: string;

  @ApiProperty({ example: 'Supervisor' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}
