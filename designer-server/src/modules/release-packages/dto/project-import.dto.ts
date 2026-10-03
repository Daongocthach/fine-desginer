import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf, ValidateNested } from 'class-validator';

export class DatasourceMappingDto {
  @ApiProperty({ format: 'uuid', description: 'Connection id in the package' })
  @IsUUID('all')
  sourceId: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, description: 'Connection of this server; null leaves its tags unconfigured' })
  @ValidateIf((_object, value) => value !== null && value !== undefined)
  @IsUUID('all')
  targetId?: string | null;
}

export class CommitProjectImportDto {
  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional({ maxLength: 50, description: 'Project code; generated when omitted' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  @Matches(/^[A-Za-z0-9_-]*$/)
  code?: string;

  @ApiPropertyOptional({ type: [DatasourceMappingDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => DatasourceMappingDto)
  datasourceMappings?: DatasourceMappingDto[];
}
