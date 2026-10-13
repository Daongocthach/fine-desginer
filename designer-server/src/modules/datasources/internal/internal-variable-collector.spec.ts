import { PrismaService } from '../../../database/prisma.service';
import { OpcUaClientService } from '../opc-ua-client.service';
import { TagValueCollector } from '../tag-value-collector.service';
import { TagValueStore } from '../tag-value-store.service';
import { InternalVariableStore } from './internal-variable-store.service';

describe('TagValueCollector internal variables', () => {
  function setup() {
    const prisma = {
      datasource: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ type: 'INTERNAL', config: {} }),
      },
    };
    const store = {
      activeDatasources: jest.fn().mockResolvedValue(['internal']),
      claimPoll: jest.fn().mockResolvedValue(true),
      demanded: jest.fn().mockResolvedValue(['iv|a', 'iv|b']),
      write: jest.fn().mockResolvedValue(undefined),
      markLive: jest.fn().mockResolvedValue(undefined),
      releasePoll: jest.fn(),
      clear: jest.fn(),
    };
    const variables = {
      read: jest
        .fn()
        .mockResolvedValue(
          new Map([
            [
              'iv|a',
              { value: { ok: 1 }, quality: 'Good', timestamp: 't', readAt: 1 },
            ],
          ]),
        ),
    };
    const opcUa = { read: jest.fn(), parseConfig: jest.fn() };
    const collector = new TagValueCollector(
      prisma as unknown as PrismaService,
      opcUa as unknown as OpcUaClientService,
      store as unknown as TagValueStore,
      undefined,
      undefined,
      variables as unknown as InternalVariableStore,
    );
    return { collector, store, variables, opcUa };
  }

  it('copies watched variables into the store, null when never written', async () => {
    const { collector, store, opcUa } = setup();
    await collector.tick(1000);
    const written = store.write.mock.calls[0][1] as Map<
      string,
      { value: unknown }
    >;
    expect(written.get('iv|a')?.value).toEqual({ ok: 1 });
    expect(written.get('iv|b')?.value).toBeNull();
    expect(store.markLive).toHaveBeenCalledWith('internal', expect.any(Number));
    expect(opcUa.read).not.toHaveBeenCalled();

    // Unchanged values are not written again.
    await collector.tick(2000);
    expect(store.write.mock.calls[1][1].size).toBe(0);
  });

  it('reads missing variables for a request', async () => {
    const { collector, store } = setup();
    const values = await collector.readMissing(
      'internal',
      {},
      ['iv|a'],
      'INTERNAL',
    );
    expect(values.get('iv|a')?.value).toEqual({ ok: 1 });
    expect(store.write).toHaveBeenCalled();
  });
});
