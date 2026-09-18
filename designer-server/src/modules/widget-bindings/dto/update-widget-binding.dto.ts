import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateWidgetBindingDto } from './create-widget-binding.dto';
export class UpdateWidgetBindingDto extends PartialType(
  OmitType(CreateWidgetBindingDto, ['widgetId'] as const),
) {}
