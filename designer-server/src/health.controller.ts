import { Controller, Get, HttpStatus, Optional, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from './common/decorators/public.decorator';
import { PrismaService } from './database/prisma.service';
import { AgentGatewayService } from './modules/designer-agent/agent-gateway.service';
import {
  getSystemMetrics,
  type SystemMetrics,
} from './common/utils/system-metrics.util';

/** A database that does not answer within this is reported down. */
const DATABASE_CHECK_TIMEOUT_MS = 2_000;

export interface DatabaseHealthReport {
  status: 'up' | 'down';
  latencyMs?: number;
}

export interface HealthCheckReport {
  status: 'ok';
  service: string;
  timestamp: string;
  database: DatabaseHealthReport;
  system: SystemMetrics;
}

export interface ReadinessReport {
  status: 'ok' | 'unavailable';
  service: string;
  checks: { database: 'up' | 'down' };
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    @Optional()
    private readonly agentGateway?: AgentGatewayService,
    @Optional()
    private readonly prisma?: PrismaService,
  ) {}

  @Public()
  @Get()
  @ApiOkResponse({
    description: 'Liveness probe and system resource diagnostics',
    schema: {
      example: {
        status: 'ok',
        service: 'fine-designer-server',
        timestamp: '2026-11-02T04:00:00.000Z',
        database: { status: 'up', latencyMs: 2 },
        system: {
          memory: {
            systemTotalBytes: 17179869184,
            systemFreeBytes: 4294967296,
            systemUsedBytes: 12884901888,
            systemUsagePercent: 75,
            processRssBytes: 67108864,
            processHeapUsedBytes: 33554432,
            processHeapTotalBytes: 45000000,
          },
          storage: {
            totalBytes: 250000000000,
            freeBytes: 125000000000,
            usedBytes: 125000000000,
            usagePercent: 50,
          },
          cpu: {
            cores: 8,
            model: 'Apple M4',
            loadAvg: [1.2, 1.5, 1.1],
          },
          uptime: {
            processSeconds: 3600,
            systemSeconds: 86400,
          },
          platform: {
            os: 'darwin',
            arch: 'arm64',
            nodeVersion: 'v25.9.0',
          },
        },
      },
    },
  })
  async check(): Promise<HealthCheckReport> {
    const database = await this.checkDatabaseDetails();
    const system = await getSystemMetrics();
    return {
      status: 'ok',
      service: 'fine-designer-server',
      timestamp: new Date().toISOString(),
      database,
      system,
    };
  }

  /**
   * Readiness for the container healthcheck and upgrade rollback: 503 unless
   * the database answers. `GET /health` stays a liveness check.
   */
  @Public()
  @Get('ready')
  @ApiOkResponse({
    schema: {
      example: {
        status: 'ok',
        service: 'fine-designer-server',
        checks: { database: 'up' },
      },
    },
  })
  @ApiServiceUnavailableResponse({ description: 'A dependency is down' })
  async ready(
    @Res({ passthrough: true }) response: Response,
  ): Promise<ReadinessReport> {
    const database = await this.checkDatabase();
    const ok = database === 'up';
    if (!ok) response.status(HttpStatus.SERVICE_UNAVAILABLE);
    return {
      status: ok ? 'ok' : 'unavailable',
      service: 'fine-designer-server',
      checks: { database },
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

  private async checkDatabaseDetails(): Promise<DatabaseHealthReport> {
    if (!this.prisma) return { status: 'down' };
    const start = performance.now();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<'down'>((resolve) => {
      timer = setTimeout(() => resolve('down'), DATABASE_CHECK_TIMEOUT_MS);
    });
    const query = this.prisma.$queryRaw`SELECT 1`.then(
      () => 'up' as const,
      () => 'down' as const,
    );
    try {
      const res = await Promise.race([query, timeout]);
      const latencyMs = Math.round(performance.now() - start);
      return { status: res, latencyMs: res === 'up' ? latencyMs : undefined };
    } finally {
      clearTimeout(timer);
    }
  }

  private async checkDatabase(): Promise<'up' | 'down'> {
    const details = await this.checkDatabaseDetails();
    return details.status;
  }
}
