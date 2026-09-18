import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { WidgetCategory } from '../widget-category.enum';

export class ListWidgetDefinitionsQueryDto {
  @IsOptional()
  @IsEnum(WidgetCategory)
  category?: WidgetCategory;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  includeInactive?: boolean;
}
