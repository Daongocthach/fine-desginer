import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateAgentConversationDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;
}

export class RenameAgentConversationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title: string;
}
