import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { BROWSE_PAGE_DEFAULT, BROWSE_PAGE_MAX } from '../opc-ua-client.service';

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

  @ApiPropertyOptional({
    description:
      'Paged browse (not recursive): offset of the first child, from `nextCursor` of the previous page.',
    default: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  cursor?: number;

  @ApiPropertyOptional({
    description: 'Paged browse: children per page.',
    default: BROWSE_PAGE_DEFAULT,
    maximum: BROWSE_PAGE_MAX,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(BROWSE_PAGE_MAX)
  limit?: number;

  @ApiPropertyOptional({
    description:
      'Paged browse: re-browse the server when the cached child list was loaded before this time (epoch ms), e.g. after Refresh.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  fresherThan?: number;

  @ApiPropertyOptional({
    description:
      'Case-insensitive substring search across displayName, browseName, and nodeId under `nodeId` (reuses browse cache).',
    example: 'Temperature',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;
}
