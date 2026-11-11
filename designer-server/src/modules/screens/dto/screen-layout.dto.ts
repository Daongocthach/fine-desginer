import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsUUID,
  Min,
  ValidateNested,
  IsOptional,
} from 'class-validator';

export class ScreenLayoutGroupDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() id: string;
  @ApiProperty({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  parentId: string | null;
  @ApiProperty() @IsInt() @Min(0) sortOrder: number;
}

export class ScreenLayoutItemDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() id: string;
  @ApiProperty({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  groupId: string | null;
  @ApiProperty() @IsInt() @Min(0) sortOrder: number;
}

export class SaveScreenLayoutDto {
  @ApiProperty({ type: [ScreenLayoutGroupDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ScreenLayoutGroupDto)
  groups: ScreenLayoutGroupDto[];

  @ApiProperty({ type: [ScreenLayoutItemDto] })
  @IsArray()
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => ScreenLayoutItemDto)
  screens: ScreenLayoutItemDto[];
}
