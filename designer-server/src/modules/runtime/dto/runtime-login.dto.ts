import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class RuntimeLoginRequestDto {
  @ApiProperty({ description: 'Username', minLength: 1, maxLength: 100 })
  @IsString()
  @Length(1, 100)
  username!: string;

  @ApiProperty({ description: 'Password', minLength: 1, maxLength: 200 })
  @IsString()
  @Length(1, 200)
  password!: string;
}

export interface RuntimeLoginUserDto {
  username: string;
  displayName: string | null;
  role: string | null;
}

export type RuntimeLoginResponseDto =
  | { ok: true; user: RuntimeLoginUserDto }
  | { ok: false };
