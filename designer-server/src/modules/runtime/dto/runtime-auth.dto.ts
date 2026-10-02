import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/** Usernames: letters, digits and . _ - (case-insensitive, stored lower-case). */
export const RUNTIME_USERNAME_PATTERN = /^[A-Za-z0-9._-]+$/;

export class RuntimeLoginDto {
  @ApiProperty({ example: 'operator1' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  username: string;

  @ApiProperty({ example: 'Operator@123' })
  @IsString()
  @MaxLength(72)
  password: string;
}

export class RuntimeRegisterDto {
  @ApiProperty({ example: 'operator1' })
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  @Matches(RUNTIME_USERNAME_PATTERN, {
    message: 'username may only contain letters, digits, ".", "_" and "-"',
  })
  username: string;

  @ApiProperty({ minLength: 6, example: 'Operator@123' })
  @IsString()
  @MinLength(6)
  @MaxLength(72)
  password: string;

  @ApiProperty({ example: 'Line 1 operator' })
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  displayName: string;
}
