import { RuntimeProjectThrottlerGuard } from './runtime-project-throttler.guard';

describe('RuntimeProjectThrottlerGuard', () => {
  const tracker = (request: object) =>
    (
      RuntimeProjectThrottlerGuard.prototype as unknown as {
        getTracker(request: object): Promise<string>;
      }
    ).getTracker.call({}, request);

  it('counts each project of one client separately', async () => {
    const a = await tracker({ ip: '10.0.0.5', params: { projectId: 'p1' } });
    const b = await tracker({ ip: '10.0.0.5', params: { projectId: 'p2' } });
    expect(a).toBe('ip:10.0.0.5:project:p1');
    expect(b).not.toBe(a);
  });

  it('keeps clients apart for the same project', async () => {
    expect(await tracker({ ip: '10.0.0.5', params: { projectId: 'p1' } })).not.toBe(
      await tracker({ ip: '10.0.0.6', params: { projectId: 'p1' } }),
    );
  });
});
