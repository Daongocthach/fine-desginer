import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { HttpApiAuthService } from './http-api-auth.service';
import type { HttpApiClient, HttpApiSendResult } from './http-api.client';
import type { HttpApiTokenReader } from './http-api-token-reader.service';
import type { TagWriteService } from '../tag-write.service';

jest.mock('../opc-ua-client.service', () => ({ OpcUaClientService: class {} }));

const pid = '10000000-0000-4000-8000-000000000001';
const base = 'https://factory.local/api/';
const bearer = {
  type: 'bearer',
  variable: 'api_token',
  loginFunction: 'login',
  refreshFunction: 'refresh',
};

/** A successful raw answer, as HttpApiClient.send returns it. */
function answer(status: number, json?: unknown): HttpApiSendResult {
  return {
    success: true,
    status,
    statusText: '',
    durationMs: 1,
    headers: {},
    body: json === undefined ? '' : JSON.stringify(json),
    truncated: false,
    ...(json === undefined ? {} : { json }),
  };
}

describe('HttpApiAuthService', () => {
  let functions: Record<string, { config: Record<string, unknown> }>;
  let variables: Map<string, string>;
  let prisma: { datasource: { findFirst: jest.Mock } };
  let client: { send: jest.Mock };
  let writer: { writeVariable: jest.Mock };
  let tokens: { read: jest.Mock };
  let service: HttpApiAuthService;

  /** Target request: GET /me with bearer auth and the given extras. */
  const me = (extra: Record<string, unknown> = {}) => ({
    url: `${base}me`,
    method: 'GET',
    auth: bearer,
    ...extra,
  });
  const sentTo = (name: string) =>
    client.send.mock.calls.filter(
      ([raw]) => (raw as { url: string }).url === `${base}${name}`,
    );
  const authOf = (call: unknown[]) =>
    (call[2] as Record<string, string>).Authorization;

  beforeEach(() => {
    variables = new Map();
    functions = {
      me: { config: me() },
      login: {
        config: {
          url: `${base}login`,
          method: 'POST',
          saveToVariables: [{ path: 'access_token', variable: 'api_token' }],
        },
      },
      refresh: {
        config: {
          url: `${base}refresh`,
          method: 'POST',
          saveToVariables: [{ path: 'access_token', variable: 'api_token' }],
        },
      },
    };
    prisma = {
      datasource: {
        findFirst: jest.fn(async ({ where }: { where: { name: string } }) =>
          functions[where.name]
            ? { name: where.name, ...functions[where.name] }
            : null,
        ),
      },
    };
    client = { send: jest.fn() };
    writer = {
      writeVariable: jest.fn(
        async (_: string, write: { name: string; value: unknown }) => {
          if (write.name === 'nope')
            throw new NotFoundException('Variable nope not found');
          variables.set(write.name, write.value as string);
          return {};
        },
      ),
    };
    tokens = {
      read: jest.fn(
        async (_: string, name: string) => variables.get(name) ?? null,
      ),
    };
    service = new HttpApiAuthService(
      prisma as unknown as PrismaService,
      client as unknown as HttpApiClient,
      writer as unknown as TagWriteService,
      tokens as unknown as HttpApiTokenReader,
    );
  });

  it('adds the Bearer header from the variable', async () => {
    variables.set('api_token', 'tok');
    client.send.mockResolvedValue(answer(200, { ok: true }));

    const result = await service.sendConfig(pid, me(), { id: 1 });

    expect(client.send).toHaveBeenCalledWith(
      me(),
      { id: 1 },
      {
        Authorization: 'Bearer tok',
      },
    );
    expect(result).toMatchObject({ success: true, status: 200 });
    expect(tokens.read).toHaveBeenCalledWith(pid, 'api_token');
  });

  it('does not override an Authorization header the request already sets', async () => {
    variables.set('api_token', 'tok');
    client.send.mockResolvedValue(answer(200, {}));

    await service.sendConfig(
      pid,
      me({ headers: { authorization: 'Basic abc' } }),
    );

    expect(client.send.mock.calls[0][2]).toEqual({});
  });

  it('logs in first when the variable is empty, then sends with the new token', async () => {
    client.send.mockImplementation(async (raw: { url: string }) =>
      raw.url === `${base}login`
        ? answer(200, { access_token: 'fresh' })
        : answer(200, { ok: true }),
    );

    const result = await service.sendConfig(pid, me());

    expect(sentTo('login')).toHaveLength(1);
    expect(writer.writeVariable).toHaveBeenCalledWith(
      pid,
      { name: 'api_token', value: 'fresh', consumer: 'designer' },
      undefined,
      { source: 'http-api' },
    );
    expect(authOf(client.send.mock.calls.at(-1)!)).toBe('Bearer fresh');
    expect(result).toMatchObject({ success: true, status: 200 });
  });

  it('on 401 runs refresh, then retries once with the new token', async () => {
    variables.set('api_token', 'old');
    client.send.mockImplementation(
      async (
        raw: { url: string },
        _vars: unknown,
        headers: Record<string, string>,
      ) => {
        if (raw.url === `${base}refresh`)
          return answer(200, { access_token: 'new' });
        if (raw.url === `${base}login`) throw new Error('not expected');
        return headers.Authorization === 'Bearer new'
          ? answer(200, { ok: true })
          : answer(401);
      },
    );

    const result = await service.sendConfig(pid, me());

    expect(sentTo('refresh')).toHaveLength(1);
    expect(sentTo('login')).toHaveLength(0);
    expect(sentTo('me')).toHaveLength(2);
    expect(result).toMatchObject({ success: true, status: 200 });
  });

  it('on 401 with a failed refresh logs in, then retries once', async () => {
    variables.set('api_token', 'old');
    client.send.mockImplementation(
      async (
        raw: { url: string },
        _vars: unknown,
        headers: Record<string, string>,
      ) => {
        if (raw.url === `${base}refresh`) return answer(401);
        if (raw.url === `${base}login`)
          return answer(200, { access_token: 'fresh' });
        return headers.Authorization === 'Bearer fresh'
          ? answer(200, { ok: true })
          : answer(401);
      },
    );

    const result = await service.sendConfig(pid, me());

    expect(sentTo('refresh')).toHaveLength(1);
    expect(sentTo('login')).toHaveLength(1);
    expect(sentTo('me')).toHaveLength(2);
    expect(result).toMatchObject({ success: true, status: 200 });
  });

  it('returns the 401 when renewing does not give a token', async () => {
    variables.set('api_token', 'old');
    client.send.mockImplementation(async (raw: { url: string }) =>
      raw.url === `${base}me` ? answer(401) : answer(500),
    );

    const result = await service.sendConfig(pid, me());

    expect(result).toMatchObject({ success: true, status: 401 });
    expect(sentTo('me')).toHaveLength(1);
  });

  it('runs one login for two concurrent 401s', async () => {
    variables.set('api_token', 'old');
    let releaseLogin: () => void = () => undefined;
    const loginDone = new Promise<void>((resolve) => (releaseLogin = resolve));
    client.send.mockImplementation(
      async (
        raw: { url: string },
        _vars: unknown,
        headers: Record<string, string>,
      ) => {
        if (raw.url === `${base}refresh`) return answer(401);
        if (raw.url === `${base}login`) {
          await loginDone;
          return answer(200, { access_token: 'fresh' });
        }
        return headers.Authorization === 'Bearer fresh'
          ? answer(200, { ok: true })
          : answer(401);
      },
    );

    const first = service.sendConfig(pid, me());
    const second = service.sendConfig(pid, me());
    await new Promise((resolve) => setImmediate(resolve));
    releaseLogin();
    const [a, b] = await Promise.all([first, second]);

    expect(sentTo('login')).toHaveLength(1);
    expect(a).toMatchObject({ success: true, status: 200 });
    expect(b).toMatchObject({ success: true, status: 200 });
  });

  it('does not recurse: a failing login is called once and not renewed', async () => {
    variables.set('api_token', 'old');
    functions.login.config = {
      url: `${base}login`,
      method: 'POST',
      auth: bearer,
    };
    client.send.mockImplementation(async (raw: { url: string }) =>
      raw.url === `${base}me` ? answer(401) : answer(401),
    );

    const result = await service.sendConfig(pid, me());

    expect(sentTo('login')).toHaveLength(1);
    expect(sentTo('refresh')).toHaveLength(1);
    expect(result).toMatchObject({ success: true, status: 401 });
  });

  it('stores saved values of the target answer and reports failures per line', async () => {
    variables.set('nope', 'x');
    client.send.mockResolvedValue(answer(200, { data: { token: 't' } }));

    const result = await service.sendConfig(
      pid,
      me({
        auth: { type: 'none' },
        saveToVariables: [
          { path: 'data.token', variable: 'api_token' },
          { path: 'missing', variable: 'api_token' },
          { path: 'data.token', variable: 'nope' },
        ],
      }),
    );

    expect(variables.get('api_token')).toBe('t');
    expect(result).toMatchObject({
      savedVariables: [
        { variable: 'api_token', ok: true },
        { variable: 'nope', ok: false, error: 'Variable nope not found' },
      ],
    });
  });

  it('does not save from a non-2xx or non-JSON answer', async () => {
    client.send.mockResolvedValueOnce(answer(500, { access_token: 'x' }));
    client.send.mockResolvedValueOnce(answer(200));

    const failed = await service.sendConfig(
      pid,
      me({
        auth: { type: 'none' },
        saveToVariables: [{ path: 'access_token', variable: 'api_token' }],
      }),
    );
    const empty = await service.sendConfig(
      pid,
      me({
        auth: { type: 'none' },
        saveToVariables: [{ path: 'access_token', variable: 'api_token' }],
      }),
    );

    expect(writer.writeVariable).not.toHaveBeenCalled();
    expect(failed).not.toHaveProperty('savedVariables');
    expect(empty).not.toHaveProperty('savedVariables');
  });

  it('callFunction looks the saved request up and sends vars to it only', async () => {
    variables.set('api_token', 'tok');
    client.send.mockResolvedValue(answer(200, { ok: true }));

    await service.callFunction(pid, 'me', { id: 9 }, 'runtime');

    expect(client.send).toHaveBeenCalledWith(
      expect.objectContaining({ url: `${base}me` }),
      { id: 9 },
      { Authorization: 'Bearer tok' },
    );
    expect(prisma.datasource.findFirst).toHaveBeenCalledWith({
      where: { projectId: pid, type: 'HTTP_API', name: 'me' },
    });
  });

  it('callFunction refuses an unknown name with 404', async () => {
    await expect(service.callFunction(pid, 'missing')).rejects.toThrow(
      'HTTP API "missing" not found',
    );
  });
});
