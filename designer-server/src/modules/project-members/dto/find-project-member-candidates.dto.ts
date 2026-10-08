import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class FindProjectMemberCandidatesDto {
  /** Matches username or display name (case-insensitive); empty lists every candidate. */
  @ApiPropertyOptional({ example: 'operator' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
