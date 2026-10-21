import { Controller, Get, HttpStatus, Optional, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from './common/decorators/public.decorator';
import { PrismaService } from './database/prisma.service';
import {
  RedisHealth,
  RedisService,
  RedisStatus,
} from './database/redis.service';
import { AgentGatewayService } from './modules/designer-agent/agent-gateway.service';

/** A database that does not answer within this is reported down. */
const DATABASE_CHECK_TIMEOUT_MS = 2_000;

export interface ReadinessReport {
  status: 'ok' | 'unavailable';
  service: string;
  checks: { database: 'up' | 'down'; redis: RedisStatus };
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    @Optional()
    private readonly agentGateway?: AgentGatewayService,
    @Optional()
    private readonly redis?: RedisService,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  @Public()
  @Get()
  @ApiOkResponse({
    schema: { example: { status: 'ok', service: 'fine-designer-server' } },
  })
  check() {
    return { status: 'ok', service: 'fine-designer-server' };
  }

  /**
   * Readiness for the container healthcheck and upgrade rollback: 503 unless
   * the database answers and, when configured, Redis does too (poll leases
   * fail closed without it). `GET /health` stays a liveness check.
   */
  @Public()
  @Get('ready')
  @ApiOkResponse({
    schema: {
      example: {
        status: 'ok',
        service: 'fine-designer-server',
        checks: { database: 'up', redis: 'up' },
      },
    },
  })
  @ApiServiceUnavailableResponse({ description: 'A dependency is down' })
  async ready(
    @Res({ passthrough: true }) response: Response,
  ): Promise<ReadinessReport> {
    const [database, redis] = await Promise.all([
      this.checkDatabase(),
      this.redis ? this.redis.ping() : Promise.resolve<RedisStatus>('disabled'),
    ]);
    const ok = database === 'up' && redis !== 'down';
    if (!ok) response.status(HttpStatus.SERVICE_UNAVAILABLE);
    return {
      status: ok ? 'ok' : 'unavailable',
      service: 'fine-designer-server',
      checks: { database, redis },
    };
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

  private async checkDatabase(): Promise<'up' | 'down'> {
    if (!this.prisma) return 'down';
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<'down'>((resolve) => {
      timer = setTimeout(() => resolve('down'), DATABASE_CHECK_TIMEOUT_MS);
    });
    const query = this.prisma.$queryRaw`SELECT 1`.then(
      () => 'up' as const,
      () => 'down' as const,
    );
    try {
      return await Promise.race([query, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
