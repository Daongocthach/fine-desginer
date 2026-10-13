import { createServer, type Server, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';
import { ConfigService } from '@nestjs/config';
import {
  startModbusSimulator,
  type ModbusSimulator,
} from '../../../../scripts/modbus-simulator';
import { ModbusClientService } from './modbus-client.service';
import {
  normalizeModbusConfig,
  type ModbusConnectionConfig,
} from './modbus-config';
import { ModbusError } from './modbus-errors';
import { pollModbus } from './modbus-poll';
import { modbusPointOf, modbusValueKey } from './modbus-address';

const allowAll = new ConfigService({ MODBUS_ALLOWED_HOSTS: '*' });

function configFor(
  port: number,
  extra: Record<string, unknown> = {},
): ModbusConnectionConfig {
  return normalizeModbusConfig({
    host: '127.0.0.1',
    port,
    timeoutMs: 500,
    ...extra,
  });
}

/** A port nothing listens on. */
async function closedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

/** Accepts TCP connections and never answers (or answers garbage). */
async function rawServer(
  reply?: Buffer,
): Promise<{ port: number; close(): Promise<void> }> {
  const sockets = new Set<Socket>();
  const server: Server = createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => undefined);
    if (reply) socket.on('data', () => socket.write(reply));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    port: (server.address() as AddressInfo).port,
    close: () =>
      new Promise((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
      }),
  };
}

describe('ModbusClientService (local simulator)', () => {
  let sim: ModbusSimulator;
  let client: ModbusClientService;

  beforeEach(async () => {
    sim = await startModbusSimulator();
    client = new ModbusClientService(allowAll);
  });

  afterEach(async () => {
    await client.onModuleDestroy();
    await sim.close();
  });

  it('reads registers and bits of every area', async () => {
    const config = configFor(sim.port);
    await expect(
      client.read(config, { area: 'HR', offset: 0, quantity: 3 }),
    ).resolves.toEqual(
      expect.objectContaining({ registers: [1234, 64302, 65000] }),
    );
    await expect(
      client.read(config, { area: 'IR', offset: 0, quantity: 1 }),
    ).resolves.toEqual(expect.objectContaining({ registers: [250] }));
    const coils = await client.read(config, {
      area: 'CO',
      offset: 0,
      quantity: 4,
    });
    expect(coils.bits).toEqual([true, false, true, false]);
    const inputs = await client.read(config, {
      area: 'DI',
      offset: 0,
      quantity: 4,
    });
    expect(inputs.bits).toEqual([true, false, false, true]);
    expect(client.openConnections).toBe(1);
  });

  it('reports PLC exceptions without dropping the connection', async () => {
    const config = configFor(sim.port);
    const error = await client
      .read(config, { area: 'HR', offset: 2000, quantity: 1 })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ModbusError);
    expect(error).toEqual(
      expect.objectContaining({ code: 'MODBUS_EXCEPTION', exceptionCode: 2 }),
    );
    expect((error as ModbusError).exceptionName).toBe('ILLEGAL_DATA_ADDRESS');
    expect(client.openConnections).toBe(1);
    await expect(
      client.read(config, { area: 'HR', offset: 0, quantity: 1 }),
    ).resolves.toEqual(expect.objectContaining({ registers: [1234] }));
  });

  it('writes coils and holding registers (FC05, FC06, FC16)', async () => {
    const config = configFor(sim.port);
    await expect(
      client.write(config, { area: 'CO', offset: 1, bit: true }),
    ).resolves.toEqual(
      expect.objectContaining({ latencyMs: expect.any(Number) }),
    );
    expect(sim.coils.get(1)).toBe(true);
    await client.write(config, { area: 'HR', offset: 5, registers: [4321] });
    expect(sim.holding.get(5)).toBe(4321);
    await client.write(config, {
      area: 'HR',
      offset: 50,
      registers: [0x41bc, 0x0000],
    });
    await expect(
      client.read(config, { area: 'HR', offset: 50, quantity: 2 }),
    ).resolves.toEqual(
      expect.objectContaining({ registers: [0x41bc, 0x0000] }),
    );
  });

  it('reports a refused write as a PLC exception', async () => {
    const config = configFor(sim.port);
    await expect(
      client.write(config, { area: 'HR', offset: 2000, registers: [1] }),
    ).rejects.toEqual(
      expect.objectContaining({ code: 'MODBUS_EXCEPTION', exceptionCode: 2 }),
    );
    expect(client.openConnections).toBe(1);
  });

  it('sends one request at a time per PLC', async () => {
    sim.setDelay(30);
    const config = configFor(sim.port);
    await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        client.read(config, { area: 'HR', offset: i, quantity: 1 }),
      ),
    );
    expect(sim.maxConcurrent).toBe(1);
    expect(sim.requests).toHaveLength(5);
  });

  it('times out when the PLC does not answer, then reconnects after backoff', async () => {
    sim.setSilent(true);
    const config = configFor(sim.port);
    await expect(
      client.read(config, { area: 'HR', offset: 0, quantity: 1 }),
    ).rejects.toEqual(expect.objectContaining({ code: 'TIMEOUT' }));
    // The socket of a timed-out request is closed.
    expect(client.openConnections).toBe(0);
    sim.setSilent(false);
    // During backoff the last error is returned without a new request...
    const before = sim.requests.length;
    await expect(
      client.read(config, { area: 'HR', offset: 0, quantity: 1 }),
    ).rejects.toEqual(expect.objectContaining({ code: 'TIMEOUT' }));
    expect(sim.requests.length).toBe(before);
    // ...unless the user explicitly asks to read now.
    await expect(
      client.read(
        config,
        { area: 'HR', offset: 0, quantity: 1 },
        { ignoreBackoff: true },
      ),
    ).resolves.toEqual(expect.objectContaining({ registers: [1234] }));
  });

  it('closes the shared socket when the config is released', async () => {
    const config = configFor(sim.port);
    await client.read(config, { area: 'HR', offset: 0, quantity: 1 });
    expect(client.openConnections).toBe(1);
    await client.release(config);
    expect(client.openConnections).toBe(0);
    await client.read(config, { area: 'HR', offset: 0, quantity: 1 });
    expect(client.openConnections).toBe(1);
  });

  it('probes TCP and Modbus separately', async () => {
    const config = configFor(sim.port);
    const tcpOnly = await client.probe(config);
    expect(tcpOnly.tcp.ok).toBe(true);
    expect(tcpOnly.read).toBeUndefined();
    const read = await client.probe(config, {
      area: 'HR',
      offset: 0,
      quantity: 2,
    });
    expect(read.read).toEqual(
      expect.objectContaining({ ok: true, registers: [1234, 64302] }),
    );
    const refused = await client.probe(config, {
      area: 'HR',
      offset: 5000,
      quantity: 1,
    });
    expect(refused.tcp.ok).toBe(true);
    expect(refused.read).toEqual(
      expect.objectContaining({
        ok: false,
        error: expect.objectContaining({ code: 'MODBUS_EXCEPTION' }),
      }),
    );
    // Probes never use (or leave) a shared socket.
    expect(client.openConnections).toBe(0);
  });

  it('refuses hosts outside MODBUS_ALLOWED_HOSTS', async () => {
    const strict = new ModbusClientService(
      new ConfigService({ MODBUS_ALLOWED_HOSTS: '10.0.0.0/8' }),
    );
    await expect(
      strict.read(configFor(sim.port), { area: 'HR', offset: 0, quantity: 1 }),
    ).rejects.toEqual(expect.objectContaining({ code: 'HOST_NOT_ALLOWED' }));
    await expect(strict.probe(configFor(sim.port))).rejects.toEqual(
      expect.objectContaining({ code: 'HOST_NOT_ALLOWED' }),
    );
    await strict.onModuleDestroy();
  });
});

describe('ModbusClientService (network failures)', () => {
  let client: ModbusClientService;
  beforeEach(() => {
    client = new ModbusClientService(allowAll);
  });
  afterEach(() => client.onModuleDestroy());

  it('reports a refused connection', async () => {
    const port = await closedPort();
    const result = await client.probe(configFor(port), {
      area: 'HR',
      offset: 0,
      quantity: 1,
    });
    expect(result.tcp).toEqual(
      expect.objectContaining({
        ok: false,
        error: expect.objectContaining({ code: 'CONNECTION_REFUSED' }),
      }),
    );
    await expect(
      client.read(configFor(port), { area: 'HR', offset: 0, quantity: 1 }),
    ).rejects.toEqual(expect.objectContaining({ code: 'CONNECTION_REFUSED' }));
  });

  it('does not report success when TCP opens but nothing speaks Modbus', async () => {
    const silent = await rawServer();
    try {
      const result = await client.probe(configFor(silent.port), {
        area: 'HR',
        offset: 0,
        quantity: 1,
      });
      expect(result.tcp.ok).toBe(true);
      expect(result.read).toEqual(
        expect.objectContaining({
          ok: false,
          error: expect.objectContaining({ code: 'TIMEOUT' }),
        }),
      );
    } finally {
      await silent.close();
    }
  });

  it('does not accept a garbage reply as data', async () => {
    const garbage = await rawServer(
      Buffer.from('HTTP/1.1 400 Bad Request\r\n\r\n'),
    );
    try {
      const result = await client.probe(configFor(garbage.port), {
        area: 'HR',
        offset: 0,
        quantity: 1,
      });
      expect(result.tcp.ok).toBe(true);
      expect(result.read?.ok).toBe(false);
    } finally {
      await garbage.close();
    }
  });
});

describe('pollModbus', () => {
  let sim: ModbusSimulator;
  let client: ModbusClientService;
  beforeEach(async () => {
    sim = await startModbusSimulator({ lastAddress: 49 });
    client = new ModbusClientService(allowAll);
  });
  afterEach(async () => {
    await client.onModuleDestroy();
    await sim.close();
  });

  const key = (
    address: string,
    dataType: string,
    modbus: Record<string, unknown> = {},
  ) => modbusValueKey(modbusPointOf({ address, dataType, config: { modbus } }));

  it('decodes merged blocks and isolates an address the PLC refuses', async () => {
    const good = key('HR:48', 'INT16');
    const bad = key('HR:49', 'FLOAT32'); // 49-50, 50 is outside the PLC mapping
    const float = key('HR:20', 'FLOAT32', { byteOrder: 'CDAB' });
    const state = { isolated: new Set<string>(), lastGood: new Map() };
    const result = await pollModbus(
      client,
      configFor(sim.port),
      [good, bad, float],
      state,
    );
    expect(result.error).toBeUndefined();
    expect(result.values.get(float)).toEqual(
      expect.objectContaining({ value: 23.5, quality: 'GOOD' }),
    );
    expect(result.values.get(good)).toEqual(
      expect.objectContaining({ value: 0, quality: 'GOOD' }),
    );
    expect(result.values.get(bad)).toEqual(
      expect.objectContaining({ value: null, quality: 'BAD_ADDRESS' }),
    );
    expect(state.isolated.has(bad)).toBe(true);
    // Next cycle reads the refused tag on its own straight away.
    sim.requests.length = 0;
    await pollModbus(client, configFor(sim.port), [good, bad, float], state);
    expect(sim.requests).toEqual(
      expect.arrayContaining([
        ['HR', 48, 1],
        ['HR', 49, 2],
        ['HR', 20, 2],
      ]),
    );
    expect(sim.requests).toHaveLength(3);
  });

  it('keeps the last value with an uncertain quality and its real timestamp when the PLC is lost', async () => {
    const counter = key('HR:0', 'INT16');
    const state = { isolated: new Set<string>(), lastGood: new Map() };
    const first = await pollModbus(
      client,
      configFor(sim.port),
      [counter],
      state,
    );
    const good = first.values.get(counter)!;
    expect(good).toEqual(
      expect.objectContaining({ value: 1234, quality: 'GOOD' }),
    );
    sim.setSilent(true);
    const lost = await pollModbus(
      client,
      configFor(sim.port),
      [counter],
      state,
    );
    expect(lost.error?.code).toBe('TIMEOUT');
    expect(lost.values.get(counter)).toEqual(
      expect.objectContaining({
        value: 1234,
        quality: 'UNCERTAIN_LAST_KNOWN_VALUE',
        timestamp: good.timestamp,
      }),
    );
  });

  it('reports invalid keys and configs as configuration errors', async () => {
    const result = await pollModbus(client, null, [
      'mb|invalid|tag',
      key('HR:0', 'INT16'),
    ]);
    expect(result.error?.code).toBe('CONFIG_ERROR');
    expect([...result.values.values()].map((v) => v.quality)).toEqual([
      'BAD_CONFIG',
      'BAD_CONFIG',
    ]);
    expect(sim.requests).toHaveLength(0);
  });
});
