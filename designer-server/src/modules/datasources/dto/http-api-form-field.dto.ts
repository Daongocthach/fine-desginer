import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsString } from 'class-validator';

/** One row of a form-data or x-www-form-urlencoded body. */
export class HttpApiFormFieldDto {
  @ApiProperty({ example: 'name' })
  @IsString()
  key: string;

  @ApiProperty({ example: '{{name}}' })
  @IsString()
  value: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  enabled: boolean;
}
