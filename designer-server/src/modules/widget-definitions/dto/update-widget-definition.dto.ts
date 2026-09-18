import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateWidgetDefinitionDto } from './create-widget-definition.dto';

export class UpdateWidgetDefinitionDto extends PartialType(
  OmitType(CreateWidgetDefinitionDto, ['type'] as const),
) {}
