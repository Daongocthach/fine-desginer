import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, OmitType } from '@nestjs/swagger';
import { CreateTagDto } from './create-tag.dto';

export class CreateTagItemDto extends OmitType(CreateTagDto, [
  'projectId',
  'datasourceId',
] as const) {}

export class CreateTagsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  projectId: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  datasourceId: string;

  @ApiProperty({ type: [CreateTagItemDto], maxItems: 500 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CreateTagItemDto)
  tags: CreateTagItemDto[];
}
