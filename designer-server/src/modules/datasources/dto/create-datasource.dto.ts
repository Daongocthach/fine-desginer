import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
/** A global connection; projects create their own tags on it. */
export class CreateDatasourceDto {
  @ApiProperty({ example: 'plc-line-1' })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  externalId: string;
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  name: string;
  @ApiProperty({ example: 'MODBUS_TCP' })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  type: string;
  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}
