import { Controller, Get, Optional } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Public } from './common/decorators/public.decorator';
import { RedisHealth, RedisService } from './database/redis.service';
import { AgentGatewayService } from './modules/designer-agent/agent-gateway.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    @Optional()
    private readonly agentGateway?: AgentGatewayService,
    @Optional()
    private readonly redis?: RedisService,
  ) {}

  @Public()
  @Get()
  @ApiOkResponse({
    schema: { example: { status: 'ok', service: 'fine-designer-server' } },
  })
  check() {
    return { status: 'ok', service: 'fine-designer-server' };
  }

  @Public()
  @Get('ai')
  @ApiOkResponse({
    description: 'Check 9Router AI Gateway connection status',
  })
  async checkAi() {
    if (!this.agentGateway) {
      return {
        connected: false,
        models: [],
        defaultModel: '',
        message: 'Dịch vụ AI Gateway chưa được khởi tạo.',
        baseUrl: '',
        latencyMs: 0,
      };
    }
    return this.agentGateway.status();
  }

  /** Redis is optional, so "down" is reported with HTTP 200 (degraded, not failed). */
  @Public()
  @Get('redis')
  @ApiOkResponse({
    description: 'Check Redis cache connection status',
    schema: {
      example: {
        connected: true,
        status: 'up',
        message: 'Đã kết nối Redis.',
        latencyMs: 1,
      },
    },
  })
  async checkRedis(): Promise<RedisHealth> {
    if (!this.redis) {
      return {
        connected: false,
        status: 'disabled',
        message: 'Dịch vụ Redis chưa được khởi tạo.',
        latencyMs: 0,
      };
    }
    return this.redis.health();
  }
}
