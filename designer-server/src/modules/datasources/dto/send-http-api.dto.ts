import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsObject, IsOptional, IsString } from 'class-validator';
import { HTTP_API_METHODS, type HttpApiMethod } from '../http-api/http-api.config';
import { IsHttpApiVars, type HttpApiVars } from '../http-api/http-api-vars';

/** A request as it is being edited, sent once without saving it. */
export class SendHttpApiDto {
  @ApiProperty({ example: 'https://factory.local/api/items/{{id}}' })
  @IsString()
  url: string;

  @ApiProperty({ enum: HTTP_API_METHODS })
  @IsIn(HTTP_API_METHODS)
  method: HttpApiMethod;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  body?: string | null;

  @ApiPropertyOptional({ type: Object, example: { id: 42 } })
  @IsOptional()
  @IsHttpApiVars()
  vars?: HttpApiVars;
}
