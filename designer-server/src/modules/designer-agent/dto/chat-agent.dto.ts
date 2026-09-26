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

export class AgentSkillDto {
  @IsString() @MinLength(1) @MaxLength(100) id: string;
  @IsString() @MinLength(1) @MaxLength(100) name: string;
  @IsString() @MaxLength(300) description: string;
  @IsString() @MinLength(1) @MaxLength(8000) instructions: string;
  @IsBoolean() enabled: boolean;
}

export class AgentHistoryDto {
  @IsIn(['user', 'assistant']) role: 'user' | 'assistant';
  @IsString() @MaxLength(8000) content: string;
}

export class ChatAgentDto {
  @IsUUID() requestId: string;
  @IsIn(['discuss', 'design']) mode: 'discuss' | 'design';
  @IsString() @MinLength(1) @MaxLength(8000) prompt: string;
  @IsOptional() @IsString() @MaxLength(200) model?: string;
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
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => AgentHistoryDto)
  history?: AgentHistoryDto[];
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
