import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateWidgetActionDto } from './create-widget-action.dto';
export class UpdateWidgetActionDto extends PartialType(
  OmitType(CreateWidgetActionDto, ['widgetId'] as const),
) {}
