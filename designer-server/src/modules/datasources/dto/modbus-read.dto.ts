import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';
import {
  MODBUS_AREAS,
  MODBUS_BYTE_ORDERS,
  MODBUS_DATA_TYPES,
  MODBUS_MAX_ADDRESS,
  MODBUS_READ_MAX_BITS,
  MODBUS_READ_MAX_REGISTERS,
  type ModbusArea,
  type ModbusByteOrder,
  type ModbusDataType,
} from '../modbus/modbus.constants';

const upper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

/** A Modbus address range to read, without decoding. */
export class ModbusProbeDto {
  @ApiProperty({ enum: MODBUS_AREAS, example: 'HR' })
  @Transform(upper)
  @IsIn(MODBUS_AREAS)
  area: ModbusArea;

  @ApiProperty({ minimum: 0, maximum: MODBUS_MAX_ADDRESS, example: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MODBUS_MAX_ADDRESS)
  offset: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: Math.max(MODBUS_READ_MAX_REGISTERS, MODBUS_READ_MAX_BITS),
    description: `Registers (at most ${MODBUS_READ_MAX_REGISTERS}) or bits (at most ${MODBUS_READ_MAX_BITS}). Derived from dataType when decoding.`,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Math.max(MODBUS_READ_MAX_REGISTERS, MODBUS_READ_MAX_BITS))
  quantity?: number;
}

/**
 * `POST .../modbus/read`: reads an address range of a MODBUS_TCP connection
 * without creating tags. With `dataType` the value is decoded as a tag would be.
 */
export class ModbusReadDto extends ModbusProbeDto {
  @ApiPropertyOptional({ enum: MODBUS_DATA_TYPES })
  @IsOptional()
  @Transform(upper)
  @IsIn(MODBUS_DATA_TYPES)
  dataType?: ModbusDataType;

  @ApiPropertyOptional({ enum: MODBUS_BYTE_ORDERS, default: 'ABCD' })
  @IsOptional()
  @Transform(upper)
  @IsIn(MODBUS_BYTE_ORDERS)
  byteOrder?: ModbusByteOrder;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  scale?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  valueOffset?: number;
}
