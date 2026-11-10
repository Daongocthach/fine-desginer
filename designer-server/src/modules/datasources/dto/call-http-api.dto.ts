import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { IsHttpApiVars, type HttpApiVars } from '../http-api/http-api-vars';

export class CallHttpApiDto {
  @ApiProperty({
    description: 'Name of the HTTP_API datasource',
    example: 'running_products',
  })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional({
    type: Object,
    description: 'Values for the {{name}} placeholders of the request',
    example: { id: 42 },
  })
  @IsOptional()
  @IsHttpApiVars()
  vars?: HttpApiVars;
}
