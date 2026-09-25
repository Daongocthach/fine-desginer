import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SaveScreenDesignDto } from '../../screens/dto/save-screen-design.dto';
import { AgentDesignOperationDto } from './agent-design-operation.dto';

export class ValidateAgentDesignDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  assistantMessage: string;

  /** Legacy full-document output remains accepted while providers migrate to operations. */
  @IsOptional()
  @ValidateNested()
  @Type(() => SaveScreenDesignDto)
  design?: SaveScreenDesignDto;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => AgentDesignOperationDto)
  operations?: AgentDesignOperationDto[];
}
