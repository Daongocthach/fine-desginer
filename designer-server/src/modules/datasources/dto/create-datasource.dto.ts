import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
export class CreateDatasourceDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() projectId: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() gatewayId: string;
  @ApiProperty({ example: 'plc-line-1' })
  @IsString()
  @MaxLength(255)
  externalId: string;
  @ApiProperty() @IsString() @MaxLength(150) name: string;
  @ApiProperty({ example: 'MODBUS_TCP' })
  @IsString()
  @MaxLength(50)
  type: string;
  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}
