import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SaveScreenDesignDto } from '../../screens/dto/save-screen-design.dto';

export const AGENT_CHAT_MODES = ['discuss', 'design', 'auto'] as const;
export type AgentChatMode = (typeof AGENT_CHAT_MODES)[number];

export class AgentSkillDto {
  @IsString() @MinLength(1) @MaxLength(100) id: string;
  @IsString() @MinLength(1) @MaxLength(100) name: string;
  @IsString() @MaxLength(300) description: string;
  @IsString() @MinLength(1) @MaxLength(8000) instructions: string;
  @IsBoolean() enabled: boolean;
}

export class ChatAgentDto {
  /** Conversation the request belongs to; the server loads its history. */
  @IsUUID() conversationId: string;
  /** Becomes the id of the stored USER message. */
  @IsUUID() requestId: string;
  /** Place an interrupt request ahead of waiting work (the active job is stopped separately). */
  @IsOptional() @IsBoolean() priority?: boolean;
  /**
   * `auto` answers questions and designs UI requests in a single model call,
   * without a separate plan approval; `discuss` + `design` is the planned flow.
   */
  @IsIn(AGENT_CHAT_MODES) mode: AgentChatMode;
  @IsString() @MinLength(1) @MaxLength(8000) prompt: string;
  @IsOptional() @IsString() @MaxLength(200) model?: string;
  /** Ask for an outline before building a new screen (agent setting, default on). */
  @IsOptional() @IsBoolean() outlineFirst?: boolean;
  @IsOptional() @IsUUID() approvedPlanId?: string;
  @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER) revision: number;
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  baseVersion?: number;
  @IsDefined()
  @ValidateNested()
  @Type(() => SaveScreenDesignDto)
  draft: SaveScreenDesignDto;
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => AgentSkillDto)
  skills: AgentSkillDto[];
  /** Widgets selected on the canvas; tools act on them by default. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  selection?: string[];
  /** Names of the attached images, kept in the history (image data is not stored). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @MaxLength(255, { each: true })
  imageNames?: string[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @MaxLength(450000, { each: true })
  @Matches(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/, {
    each: true,
  })
  images?: string[];
}
