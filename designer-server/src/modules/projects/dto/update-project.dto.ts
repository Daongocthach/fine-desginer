import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { CreateProjectDto } from './create-project.dto';

export class UpdateProjectDto extends PartialType(CreateProjectDto) {
  /** Runtime favicon returned by POST /projects/:id/favicon; empty: the FinePro logo. */
  @ApiPropertyOptional({ maxLength: 2048 })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  runtimeFaviconUrl?: string;

  /** Widget theme `{ fontFamily?, radius?, light?, dark? }`; null: the built-in theme. */
  @ApiPropertyOptional({ type: Object, nullable: true })
  @IsOptional()
  @IsObject()
  hmiTheme?: Record<string, unknown> | null;

  /** SIMULATOR tags keep changing on the runtime; off: they rest at their initial value there. */
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  runtimeSimulation?: boolean;
}
