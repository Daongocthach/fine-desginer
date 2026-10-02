import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ScreenDesignMetadataDto,
  ScreenDesignWidgetDto,
} from '../../screens/dto/save-screen-design.dto';

export const AGENT_DESIGN_OPERATION_TYPES = [
  'ADD_WIDGET',
  'UPDATE_WIDGET',
  'REMOVE_WIDGET',
  'UPDATE_SCREEN',
] as const;

export type AgentDesignOperationType =
  (typeof AGENT_DESIGN_OPERATION_TYPES)[number];

export class AgentDesignOperationDto {
  @IsIn(AGENT_DESIGN_OPERATION_TYPES)
  type: AgentDesignOperationType;

  @ValidateIf((operation: AgentDesignOperationDto) =>
    ['UPDATE_WIDGET', 'REMOVE_WIDGET'].includes(operation.type),
  )
  @IsDefined()
  @IsUUID()
  widgetId?: string;

  @ValidateIf((operation: AgentDesignOperationDto) =>
    ['ADD_WIDGET', 'UPDATE_WIDGET'].includes(operation.type),
  )
  @IsDefined()
  @ValidateNested()
  @Type(() => ScreenDesignWidgetDto)
  widget?: ScreenDesignWidgetDto;

  @ValidateIf(
    (operation: AgentDesignOperationDto) => operation.type === 'UPDATE_SCREEN',
  )
  @IsDefined()
  @ValidateNested()
  @Type(() => ScreenDesignMetadataDto)
  screen?: ScreenDesignMetadataDto;
}

export class ApplyAgentProposalDto {
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  baseVersion: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => AgentDesignOperationDto)
  operations: AgentDesignOperationDto[];

  /** Assistant message carrying the proposal; it is marked applied. */
  @IsOptional()
  @IsUUID()
  messageId?: string;
}
