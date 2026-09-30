import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OpcUaClientService } from './opc-ua-client.service';

describe('OpcUaClientService endpoint allowlist', () => {
  it('accepts every valid OPC UA host when wildcard is configured', () => {
    const config = {
      get: jest.fn().mockReturnValue('*'),
    } as unknown as ConfigService;
    const service = new OpcUaClientService(config);

    expect(() =>
      service.parseConfig({ endpoint: 'opc.tcp://192.168.160.27:4841' }),
    ).not.toThrow();
    expect(() =>
      service.parseConfig({ endpoint: 'opc.tcp://plc.example.internal:4840' }),
    ).not.toThrow();
  });

  it('still rejects non-OPC protocols with wildcard enabled', () => {
    const config = {
      get: jest.fn().mockReturnValue('*'),
    } as unknown as ConfigService;
    const service = new OpcUaClientService(config);

    expect(() =>
      service.parseConfig({ endpoint: 'http://192.168.1.10' }),
    ).toThrow(BadRequestException);
  });
});

describe('OpcUaClientService permissive connections', () => {
  const service = new OpcUaClientService({
    get: jest.fn().mockReturnValue('*'),
  } as unknown as ConfigService);

  it('accepts link-local and unspecified addresses with wildcard', () => {
    for (const endpoint of [
      'opc.tcp://169.254.10.10:4840',
      'opc.tcp://0.0.0.0:4840',
      'opc.tcp://[fe80::1]:4840',
    ]) {
      expect(() => service.parseConfig({ endpoint })).not.toThrow();
    }
  });

  it('accepts username authentication over SecurityMode None', () => {
    expect(() =>
      service.parseConfig({
        endpoint: 'opc.tcp://localhost:4840',
        authentication: { type: 'username', username: 'u', password: 'p' },
      }),
    ).not.toThrow();
  });
});

describe('OpcUaClientService reads', () => {
  type SessionRunner = {
    withSession: (
      config: unknown,
      operation: (session: unknown) => Promise<unknown>,
    ) => Promise<unknown>;
  };

  /** A service whose pooled session is replaced by `read`. */
  function serviceWithSession(read: jest.Mock) {
    const service = new OpcUaClientService({
      get: jest.fn().mockReturnValue('*'),
    } as unknown as ConfigService);
    jest
      .spyOn(service as unknown as SessionRunner, 'withSession')
      .mockImplementation((_config, operation) => operation({ read }));
    return service;
  }

  /** Session.read: MaxNodesPerRead for a single node, echoes NodeIds for lists. */
  function sessionRead(maxNodesPerRead: number) {
    return jest.fn((request: unknown) =>
      Promise.resolve(
        Array.isArray(request)
          ? request.map(({ nodeId }: { nodeId: string }) => ({
              value: { value: nodeId },
              statusCode: { name: 'Good' },
              sourceTimestamp: new Date('2026-09-29T00:00:00.000Z'),
            }))
          : {
              value: { value: maxNodesPerRead },
              statusCode: { isGood: () => true },
            },
      ),
    );
  }

  it('splits large reads into chunks within the server limit', async () => {
    const read = sessionRead(2);
    const service = serviceWithSession(read);
    const nodeIds = ['a', 'b', 'c', 'd', 'e'].map((name) => `ns=2;s=${name}`);

    const results = await service.read({} as never, nodeIds);

    // One read of MaxNodesPerRead, then chunks of 2, 2 and 1 nodes.
    const chunks = read.mock.calls
      .map(([request]) => request)
      .filter(Array.isArray)
      .map((request) => request.length);
    expect(chunks).toEqual([2, 2, 1]);
    expect(results.map((result) => result.value)).toEqual(nodeIds);
  });

  it('answers malformed NodeIds locally without failing the read', async () => {
    const read = sessionRead(0);
    const service = serviceWithSession(read);

    const results = await service.read({} as never, [
      'ns=2;s=Temperature',
      'not a node id',
    ]);

    expect(results.map((result) => result.quality)).toEqual([
      'Good',
      'BadNodeIdInvalid',
    ]);
    const sent = read.mock.calls
      .map(([request]) => request)
      .filter(Array.isArray)
      .flat()
      .map(({ nodeId }: { nodeId: string }) => nodeId);
    expect(sent).toEqual(['ns=2;s=Temperature']);
  });

  it('reports failed chunks per node while other chunks succeed', async () => {
    const ok = sessionRead(2);
    let lists = 0;
    const read = jest.fn((request: unknown) => {
      if (Array.isArray(request) && ++lists === 2)
        return Promise.reject(new Error('chunk timeout'));
      return ok(request);
    });
    const service = serviceWithSession(read);
    const nodeIds = ['a', 'b', 'c', 'd'].map((name) => `ns=2;s=${name}`);
    const results = await service.read({} as never, nodeIds);
    const qualities = results.map((result) => result.quality);
    expect(qualities.filter((q) => q === 'Good')).toHaveLength(2);
    expect(qualities.filter((q) => q === 'BadCommunicationError')).toHaveLength(
      2,
    );
  });

  it('fails the read when every chunk fails', async () => {
    const read = jest.fn((request: unknown) =>
      Array.isArray(request)
        ? Promise.reject(new Error('session closed'))
        : sessionRead(2)(request),
    );
    const service = serviceWithSession(read);
    await expect(
      service.read({} as never, ['ns=2;s=a', 'ns=2;s=b', 'ns=2;s=c']),
    ).rejects.toThrow('session closed');
  });
});
