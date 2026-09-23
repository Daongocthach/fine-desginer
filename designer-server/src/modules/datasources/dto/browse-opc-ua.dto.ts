import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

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
}
