import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { DataType, OPCUAServer, Variant } from 'node-opcua';
import { WebSocket } from 'ws';
import { PrismaService } from '../../database/prisma.service';
import { JwtStrategy } from '../auth/jwt.strategy';
import { DatasourcesService } from './datasources.service';
import {
  NODE_VALUES_WS_PATH,
  NODE_WS_CLOSE_FORBIDDEN,
  NODE_WS_CLOSE_UNAUTHORIZED,
  NodeValuesGateway,
} from './node-values.gateway';
import { OpcUaClientService } from './opc-ua-client.service';

/** Against a real node-opcua server, through a real WebSocket. */
const OPC_PORT = 47_000 + Math.floor(Math.random() * 1_000);
const datasourceId = '30000000-0000-4000-8000-000000000001';
/** The designer is a member of projectId only; the connection belongs to it. */
const projectId = '10000000-0000-4000-8000-000000000001';
const otherProjectId = '10000000-0000-4000-8000-000000000002';
const node = (index: number) => `ns=1;s=Node.${index}`;
const designer = {
  id: 'u1',
  username: 'eng',
  role: 'ENGINEER',
  sessionId: 's1',
  permissions: ['designer.access'],
};

jest.setTimeout(60_000);

describe('NodeValuesGateway', () => {
  const values = new Float64Array(10);
  let opcServer: OPCUAServer;
  let http: Server;
  let url: string;
  const settings: Record<string, unknown> = {
    CORS_ORIGINS: 'http://localhost:5173',
    OPC_UA_ALLOWED_HOSTS: '*',
    OPC_UA_SUBSCRIPTIONS_ENABLED: true,
  };
  const config = {
    get: (key: string, fallback?: unknown) => settings[key] ?? fallback,
    getOrThrow: () => 'secret',
  } as unknown as ConfigService;
  const opcUa = new OpcUaClientService(config);
  const jwt = {
    verifyAsync: jest.fn((token: string) =>
      token.startsWith('valid')
        ? Promise.resolve({
            sub: token,
            sid: 's1',
            exp: Date.now() / 1000 + 60,
          })
        : Promise.reject(new Error('invalid')),
    ),
  };
  const jwtStrategy = {
    validate: jest.fn(({ sub }: { sub: string }) =>
      Promise.resolve(
        sub === 'valid-viewer' ? { ...designer, permissions: [] } : designer,
      ),
    ),
  };
  const datasources = {
    opcUaConfig: jest.fn((project: string, id: string) =>
      project === projectId && id === datasourceId
        ? Promise.resolve(
            opcUa.parseConfig({
              endpoint: `opc.tcp://127.0.0.1:${OPC_PORT}/UA/Nodes`,
            }),
          )
        : Promise.reject(new NotFoundException('Datasource not found')),
    ),
  };
  const prisma = {
    projectMember: {
      findUnique: jest.fn(
        ({ where }: { where: { projectId_userId: { projectId: string } } }) =>
          Promise.resolve(
            where.projectId_userId.projectId === projectId
              ? { permission: 'VIEW' }
              : null,
          ),
      ),
    },
  };
  let gateway: NodeValuesGateway;

  beforeAll(async () => {
    opcServer = new OPCUAServer({
      port: OPC_PORT,
      hostname: '127.0.0.1',
      resourcePath: '/UA/Nodes',
      allowAnonymous: true,
    });
    await opcServer.initialize();
    const addressSpace = opcServer.engine.addressSpace!;
    const namespace = addressSpace.getOwnNamespace();
    const folder = namespace.addObject({
      organizedBy: addressSpace.rootFolder.objects,
      browseName: 'Nodes',
    });
    for (let index = 0; index < values.length; index += 1)
      namespace.addVariable({
        componentOf: folder,
        browseName: `Node${index}`,
        nodeId: node(index),
        dataType: 'Double',
        minimumSamplingInterval: 50,
        value: {
          get: () =>
            new Variant({ dataType: DataType.Double, value: values[index] }),
        },
      });
    await opcServer.start();

    http = createServer();
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
    url = `ws://127.0.0.1:${(http.address() as AddressInfo).port}${NODE_VALUES_WS_PATH}`;
    gateway = new NodeValuesGateway(
      {
        httpAdapter: { getHttpServer: () => http },
      } as unknown as HttpAdapterHost,
      config,
      jwt as unknown as JwtService,
      jwtStrategy as unknown as JwtStrategy,
      datasources as unknown as DatasourcesService,
      opcUa,
      prisma as unknown as PrismaService,
    );
    gateway.onApplicationBootstrap();
  });

  afterAll(async () => {
    gateway.onModuleDestroy();
    await opcUa.onModuleDestroy();
    await new Promise((resolve) => http.close(resolve));
    await opcServer.shutdown(0);
  });

  beforeEach(() => {
    values.fill(0);
    settings.OPC_UA_SUBSCRIPTIONS_ENABLED = true;
  });

  function open(origin = 'http://localhost:5173') {
    const socket = new WebSocket(url, { origin });
    const messages: Array<Record<string, any>> = [];
    socket.on('message', (data) => messages.push(JSON.parse(String(data))));
    const closed = new Promise<number>((resolve) =>
      socket.on('close', resolve),
    );
    const opened = new Promise<void>((resolve, reject) => {
      socket.on('open', () => resolve());
      socket.on('error', reject);
    });
    const send = (message: Record<string, unknown>) =>
      socket.send(JSON.stringify(message));
    return { socket, messages, closed, opened, send };
  }

  const until = async (condition: () => boolean, timeoutMs = 10_000) => {
    const started = Date.now();
    while (!condition()) {
      if (Date.now() - started > timeoutMs) throw new Error('Timed out');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  };

  /** Latest pushed value per node. */
  const latest = (messages: Array<Record<string, any>>) => {
    const map = new Map<string, any>();
    for (const message of messages)
      if (message.type === 'values')
        for (const reading of message.values) map.set(reading.nodeId, reading);
    return map;
  };

  it('rejects browsers from origins that are not allowed', async () => {
    await expect(open('https://evil.example').opened).rejects.toThrow();
  });

  it('closes connections that watch before authenticating or with a bad token', async () => {
    const first = open();
    await first.opened;
    first.send({
      type: 'watch',
      id: 1,
      projectId,
      datasourceId,
      nodeIds: [node(0)],
    });
    expect(await first.closed).toBe(NODE_WS_CLOSE_UNAUTHORIZED);

    const second = open();
    await second.opened;
    second.send({ type: 'auth', token: 'forged' });
    expect(await second.closed).toBe(NODE_WS_CLOSE_UNAUTHORIZED);
  });

  it('refuses users without designer.access', async () => {
    const client = open();
    await client.opened;
    client.send({ type: 'auth', token: 'valid-viewer' });
    expect(await client.closed).toBe(NODE_WS_CLOSE_FORBIDDEN);
  });

  it('pushes current values, then changes only, for the watched nodes (subscription)', async () => {
    const client = open();
    await client.opened;
    client.send({ type: 'auth', token: 'valid' });
    values[0] = 1;
    values[1] = 2;
    client.send({
      type: 'watch',
      id: 7,
      projectId,
      datasourceId,
      nodeIds: [node(0), node(1)],
    });
    await until(() => latest(client.messages).size === 2);
    expect(client.messages[0]).toEqual({ type: 'ready' });
    expect(latest(client.messages).get(node(1))).toEqual(
      expect.objectContaining({ value: 2, quality: 'Good' }),
    );
    expect(client.messages.find((m) => m.type === 'values')?.id).toBe(7);

    // A change is pushed; unwatched nodes are not.
    client.messages.length = 0;
    values[0] = 42;
    values[5] = 5;
    await until(() => latest(client.messages).get(node(0))?.value === 42);
    expect(latest(client.messages).has(node(5))).toBe(false);

    // Replacing the list: the new node's current value arrives, old ones stop.
    client.messages.length = 0;
    client.send({
      type: 'watch',
      id: 8,
      projectId,
      datasourceId,
      nodeIds: [node(5)],
    });
    await until(() => latest(client.messages).get(node(5))?.value === 5);
    values[0] = 43;
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(latest(client.messages).has(node(0))).toBe(false);
    client.socket.close();
  });

  it('polls when OPC UA subscriptions are disabled, still pushing changes only', async () => {
    settings.OPC_UA_SUBSCRIPTIONS_ENABLED = false;
    const client = open();
    await client.opened;
    client.send({ type: 'auth', token: 'valid' });
    values[2] = 3;
    client.send({
      type: 'watch',
      id: 1,
      projectId,
      datasourceId,
      nodeIds: [node(2)],
    });
    await until(() => latest(client.messages).get(node(2))?.value === 3);
    const pushes = () => client.messages.filter((m) => m.type === 'values');
    const before = pushes().length;
    await new Promise((resolve) => setTimeout(resolve, 1_300));
    expect(pushes().length).toBe(before);
    values[2] = 4;
    await until(() => latest(client.messages).get(node(2))?.value === 4, 3_000);
    client.socket.close();
  });

  it('reports unknown datasources and invalid watch messages', async () => {
    const client = open();
    await client.opened;
    client.send({ type: 'auth', token: 'valid' });
    client.send({
      type: 'watch',
      id: 3,
      projectId,
      datasourceId: '30000000-0000-4000-8000-000000000999',
      nodeIds: [node(0)],
    });
    client.send({ type: 'watch', id: 4, datasourceId: 'nope', nodeIds: 'x' });
    await until(
      () => client.messages.filter((m) => m.type === 'error').length === 2,
    );
    const errors = client.messages.filter((m) => m.type === 'error');
    expect(errors[0]).toEqual(
      expect.objectContaining({ id: 3, code: 'NOT_FOUND' }),
    );
    expect(errors[1]).toEqual(
      expect.objectContaining({ id: 4, code: 'BAD_REQUEST' }),
    );
    client.socket.close();
  });
  it('refuses watches on projects the user is not a member of, and foreign connections', async () => {
    const client = open();
    await client.opened;
    client.send({ type: 'auth', token: 'valid' });
    // Not a member of the other project.
    client.send({
      type: 'watch',
      id: 5,
      projectId: otherProjectId,
      datasourceId,
      nodeIds: [node(0)],
    });
    // Missing projectId.
    client.send({ type: 'watch', id: 6, datasourceId, nodeIds: [node(0)] });
    await until(
      () => client.messages.filter((m) => m.type === 'error').length === 2,
    );
    const errors = client.messages.filter((m) => m.type === 'error');
    expect(errors[0]).toEqual(
      expect.objectContaining({ id: 5, code: 'FORBIDDEN' }),
    );
    expect(errors[1]).toEqual(
      expect.objectContaining({ id: 6, code: 'BAD_REQUEST' }),
    );
    expect(client.messages.some((m) => m.type === 'values')).toBe(false);
    expect(datasources.opcUaConfig).not.toHaveBeenCalledWith(
      otherProjectId,
      datasourceId,
    );
    client.socket.close();
  });
});
