import { ApiProperty } from '@nestjs/swagger';
import { IsDefined, IsIn } from 'class-validator';
import { ModbusReadDto } from './modbus-read.dto';
import type { ModbusArea, ModbusDataType } from '../modbus/modbus.constants';

export class ModbusWriteDto extends ModbusReadDto {
  @ApiProperty({ enum: ['CO', 'HR'] })
  @IsIn(['CO', 'HR'])
  declare area: ModbusArea;

  @ApiProperty()
  @IsDefined()
  declare dataType: ModbusDataType;

  @ApiProperty({ description: 'Value to write directly to the PLC' })
  @IsDefined()
  value: number | boolean | string;
}
