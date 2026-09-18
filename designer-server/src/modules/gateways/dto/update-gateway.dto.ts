import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateGatewayDto } from './create-gateway.dto';
export class UpdateGatewayDto extends PartialType(
  OmitType(CreateGatewayDto, ['projectId'] as const),
) {}
