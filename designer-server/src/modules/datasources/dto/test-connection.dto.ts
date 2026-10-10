import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsOptional, IsUUID, ValidateNested } from 'class-validator';
import { ModbusProbeDto } from './modbus-read.dto';

/**
 * Optional body of `POST .../test-connection`. Only Modbus TCP uses it: the
 * test reads `tagId` (a tag of this connection) or the `probe` range. Without
 * either, the first tag of the connection is read; without tags only TCP is
 * checked.
 */
export class TestConnectionDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  tagId?: string;

  @ApiPropertyOptional({ type: ModbusProbeDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ModbusProbeDto)
  probe?: ModbusProbeDto;
}
