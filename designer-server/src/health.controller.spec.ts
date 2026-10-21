import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('reports the service as healthy', () => {
    expect(new HealthController().check()).toEqual({
      status: 'ok',
      service: 'fine-designer-server',
    });
  });

  it('checks 9Router AI connection status', async () => {
    const mockAgentGateway = {
      status: jest.fn().mockResolvedValue({
        connected: true,
        models: [{ id: 'test-model', vision: false }],
        defaultModel: 'test-model',
        message: 'Đã kết nối 9Router.',
        baseUrl: 'http://127.0.0.1:20128/v1',
        latencyMs: 12,
      }),
    };
    const controller = new HealthController(mockAgentGateway as any);
    const result = await controller.checkAi();
    expect(result).toMatchObject({
      connected: true,
      defaultModel: 'test-model',
    });
  });

  it('reports Redis connection status', async () => {
    const redis = {
      health: jest.fn().mockResolvedValue({
        connected: false,
        status: 'down',
        message: 'Không kết nối được Redis; đang dùng cache trong bộ nhớ.',
        latencyMs: 0,
      }),
    };
    const controller = new HealthController(undefined, redis as any);
    await expect(controller.checkRedis()).resolves.toMatchObject({
      connected: false,
      status: 'down',
    });
  });

  it('reports Redis as disabled when the service is missing', async () => {
    const controller = new HealthController();
    await expect(controller.checkRedis()).resolves.toMatchObject({
      connected: false,
      status: 'disabled',
    });
  });

  it('handles missing agent gateway gracefully', async () => {
    const controller = new HealthController(undefined);
    const result = await controller.checkAi();
    expect(result).toMatchObject({
      connected: false,
      models: [],
    });
  });

  describe('ready', () => {
    const response = () => ({ status: jest.fn() });
    const prisma = (result: Promise<unknown>) => ({
      $queryRaw: jest.fn(() => result),
    });
    const redis = (status: string) => ({
      ping: jest.fn().mockResolvedValue(status),
    });

    it('is ready when the database and Redis answer', async () => {
      const res = response();
      const controller = new HealthController(
        undefined,
        redis('up') as any,
        prisma(Promise.resolve([{ '?column?': 1 }])) as any,
      );
      await expect(controller.ready(res as any)).resolves.toEqual({
        status: 'ok',
        service: 'fine-designer-server',
        checks: { database: 'up', redis: 'up' },
      });
      expect(res.status).not.toHaveBeenCalled();
    });

    it('is ready without Redis when it is not configured', async () => {
      const res = response();
      const controller = new HealthController(
        undefined,
        redis('disabled') as any,
        prisma(Promise.resolve([])) as any,
      );
      await expect(controller.ready(res as any)).resolves.toMatchObject({
        status: 'ok',
        checks: { redis: 'disabled' },
      });
      expect(res.status).not.toHaveBeenCalled();
    });

    it('returns 503 when the database is down', async () => {
      const res = response();
      const controller = new HealthController(
        undefined,
        redis('up') as any,
        prisma(Promise.reject(new Error('connection refused'))) as any,
      );
      await expect(controller.ready(res as any)).resolves.toMatchObject({
        status: 'unavailable',
        checks: { database: 'down', redis: 'up' },
      });
      expect(res.status).toHaveBeenCalledWith(503);
    });

    it('returns 503 when configured Redis is down', async () => {
      const res = response();
      const controller = new HealthController(
        undefined,
        redis('down') as any,
        prisma(Promise.resolve([])) as any,
      );
      await expect(controller.ready(res as any)).resolves.toMatchObject({
        status: 'unavailable',
        checks: { database: 'up', redis: 'down' },
      });
      expect(res.status).toHaveBeenCalledWith(503);
    });

    it('reports a database that does not answer in time as down', async () => {
      jest.useFakeTimers();
      try {
        const res = response();
        const controller = new HealthController(
          undefined,
          undefined,
          prisma(new Promise(() => undefined)) as any,
        );
        const result = controller.ready(res as any);
        await jest.advanceTimersByTimeAsync(2_000);
        await expect(result).resolves.toMatchObject({
          checks: { database: 'down', redis: 'disabled' },
        });
        expect(res.status).toHaveBeenCalledWith(503);
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
