import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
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
}

/** PUT /projects/:id/widget-styles: the whole list of named widget styles. */
export class UpdateWidgetStylesDto {
  @ApiProperty({ type: [Object], description: '[{ id, name, type, config }]' })
  @IsArray()
  @ArrayMaxSize(200)
  styles!: unknown[];
}
