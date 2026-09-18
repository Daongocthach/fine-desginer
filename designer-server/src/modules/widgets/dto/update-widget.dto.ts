import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateWidgetDto } from './create-widget.dto';
export class UpdateWidgetDto extends PartialType(
  OmitType(CreateWidgetDto, ['screenId'] as const),
) {}
