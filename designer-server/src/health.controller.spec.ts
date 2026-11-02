import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('reports the service as healthy', async () => {
    const res = await new HealthController().check();
    expect(res).toMatchObject({
      status: 'ok',
      service: 'fine-designer-server',
      database: { status: 'down' },
    });
    expect(res.system).toBeDefined();
    expect(res.system.memory.systemTotalBytes).toBeGreaterThan(0);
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

    it('is ready when the database answers', async () => {
      const res = response();
      const controller = new HealthController(
        undefined,
        prisma(Promise.resolve([{ '?column?': 1 }])) as any,
      );
      await expect(controller.ready(res as any)).resolves.toEqual({
        status: 'ok',
        service: 'fine-designer-server',
        checks: { database: 'up' },
      });
      expect(res.status).not.toHaveBeenCalled();
    });

    it('returns 503 when the database is down', async () => {
      const res = response();
      const controller = new HealthController(
        undefined,
        prisma(Promise.reject(new Error('connection refused'))) as any,
      );
      await expect(controller.ready(res as any)).resolves.toMatchObject({
        status: 'unavailable',
        checks: { database: 'down' },
      });
      expect(res.status).toHaveBeenCalledWith(503);
    });

    it('reports a database that does not answer in time as down', async () => {
      jest.useFakeTimers();
      try {
        const res = response();
        const controller = new HealthController(
          undefined,
          prisma(new Promise(() => undefined)) as any,
        );
        const result = controller.ready(res as any);
        await jest.advanceTimersByTimeAsync(2_000);
        await expect(result).resolves.toMatchObject({
          checks: { database: 'down' },
        });
        expect(res.status).toHaveBeenCalledWith(503);
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
