import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import {
  HTTP_API_BODY_TYPES,
  HTTP_API_METHODS,
  type HttpApiBodyType,
  type HttpApiMethod,
} from '../http-api/http-api.config';
import { IsHttpApiVars, type HttpApiVars } from '../http-api/http-api-vars';
import { HttpApiFormFieldDto } from './http-api-form-field.dto';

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

  @ApiPropertyOptional({ enum: HTTP_API_BODY_TYPES, default: 'raw' })
  @IsOptional()
  @IsIn(HTTP_API_BODY_TYPES)
  bodyType?: HttpApiBodyType;

  @ApiPropertyOptional({ type: [HttpApiFormFieldDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => HttpApiFormFieldDto)
  formFields?: HttpApiFormFieldDto[];

  @ApiPropertyOptional({ type: Object, example: { id: 42 } })
  @IsOptional()
  @IsHttpApiVars()
  vars?: HttpApiVars;
}
