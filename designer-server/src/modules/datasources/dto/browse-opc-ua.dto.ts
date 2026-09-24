import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class BrowseOpcUaDto {
  @ApiPropertyOptional({
    description: 'Parent OPC UA NodeId. Defaults to the Objects folder.',
    example: 'ns=2;s=Devices',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(512)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  nodeId?: string;

  @ApiPropertyOptional({
    description: 'Return descendants recursively instead of direct children.',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => {
    if (value === true || value === 'true' || value === '1') return true;
    if (value === false || value === 'false' || value === '0') return false;
    return value;
  })
  recursive?: boolean;
}
