import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  username: string;

  @ApiProperty({ example: 'Admin@123' })
  @IsString()
  @MaxLength(72)
  password: string;

  @ApiPropertyOptional({
    description:
      'Keep the session after the browser closes (default true). False = browser-session cookie, short server TTL.',
  })
  @IsOptional()
  @IsBoolean()
  remember?: boolean;
}
