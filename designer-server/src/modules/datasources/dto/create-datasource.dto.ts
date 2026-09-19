import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
export class CreateDatasourceDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() projectId: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() gatewayId: string;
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
