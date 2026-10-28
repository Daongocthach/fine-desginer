import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';

export class ApplyMcpDraftDto {
  /** `draftRevision` of the reviewed proposal; a newer draft is refused (409). */
  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  draftRevision?: number;
}
