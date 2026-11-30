import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class DeleteAccountDto {
  @ApiProperty({ description: 'Current password, required to confirm' })
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;
}
