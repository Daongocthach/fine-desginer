import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

/** Most nodes one browser read may ask for (the variables in view). */
export const MAX_BROWSE_READ_NODES = 1_000;

export class ReadOpcUaNodesDto {
  @ApiProperty({
    type: [String],
    maxItems: MAX_BROWSE_READ_NODES,
    description:
      'OPC UA NodeIds whose current Value is read directly, without project tags.',
    example: ['ns=2;s=FineSimulator.Load.Tag00001'],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_BROWSE_READ_NODES)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(512, { each: true })
  nodeIds: string[];
}
