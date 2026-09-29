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
});
