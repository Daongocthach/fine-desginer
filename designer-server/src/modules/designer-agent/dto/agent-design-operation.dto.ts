import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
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

export const AGENT_TAG_OPERATION_TYPES = [
  'CREATE_TAG',
  'UPDATE_TAG',
  'DELETE_TAG',
] as const;

export class AgentNewTagDto {
  @IsUUID() datasourceId: string;
  @IsString() @MinLength(1) @MaxLength(150) name: string;
  @IsString() @MinLength(1) @MaxLength(512) address: string;
  @IsString() @MinLength(1) @MaxLength(50) dataType: string;
  @IsOptional() @IsIn(['READ', 'WRITE', 'READ_WRITE']) access?:
    'READ' | 'WRITE' | 'READ_WRITE';
  @IsOptional() @IsString() @MaxLength(50) unit?: string;
  @IsOptional() @IsObject() metadata?: Record<string, unknown>;
}

export class AgentTagPatchDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(150) name?: string;
  @IsOptional() @IsString() @MaxLength(50) unit?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(50) dataType?: string;
  @IsOptional() @IsObject() metadata?: Record<string, unknown>;
}

export class AgentTagOperationDto {
  @IsIn(AGENT_TAG_OPERATION_TYPES)
  type: (typeof AGENT_TAG_OPERATION_TYPES)[number];

  /** Placeholder id for CREATE_TAG (bindings may use it), the tag id otherwise. */
  @IsUUID() tagId: string;

  @IsOptional() @IsString() @MaxLength(150) name?: string;

  @ValidateIf(
    (operation: AgentTagOperationDto) => operation.type === 'CREATE_TAG',
  )
  @IsDefined()
  @ValidateNested()
  @Type(() => AgentNewTagDto)
  tag?: AgentNewTagDto;

  @ValidateIf(
    (operation: AgentTagOperationDto) => operation.type === 'UPDATE_TAG',
  )
  @IsDefined()
  @ValidateNested()
  @Type(() => AgentTagPatchDto)
  patch?: AgentTagPatchDto;
}

export class ApplyAgentProposalDto {
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  baseVersion: number;

  /** Widget operations; may be empty when the proposal only changes tags. */
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => AgentDesignOperationDto)
  operations: AgentDesignOperationDto[];

  /** Tag changes, applied before the widget operations (created tags first). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => AgentTagOperationDto)
  tagOperations?: AgentTagOperationDto[];

  /** Assistant message carrying the proposal; it is marked applied. */
  @IsOptional()
  @IsUUID()
  messageId?: string;
}
