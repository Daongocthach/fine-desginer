import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Public } from './common/decorators/public.decorator';
@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Public()
  @Get()
  @ApiOkResponse({
    schema: { example: { status: 'ok', service: 'fine-designer-server' } },
  })
  check() {
    return { status: 'ok', service: 'fine-designer-server' };
  }
}
