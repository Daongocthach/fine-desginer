import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'engineer@finepro.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: 3, example: 'StrongPass@123' })
  @IsString()
  @MinLength(3)
  @MaxLength(72)
  password: string;

  @ApiProperty({ example: 'Plant Engineer' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  displayName: string;
}
