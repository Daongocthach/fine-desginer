import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID, Matches, ValidateIf } from 'class-validator';

/** Script function the server runs when the project starts; both null turn it off. */
export class UpdateProjectStartupDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((dto: UpdateProjectStartupDto) => dto.scriptId !== null)
  @IsUUID()
  scriptId?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    example: 'onStart',
    description: 'Function exported by the script',
  })
  @IsOptional()
  @ValidateIf((dto: UpdateProjectStartupDto) => dto.function !== null)
  @Matches(/^[A-Za-z_$][\w$]{0,99}$/)
  function?: string | null;
}
