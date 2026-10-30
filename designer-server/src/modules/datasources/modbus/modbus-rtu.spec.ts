import { createServer, type Server, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';
import { ConfigService } from '@nestjs/config';
import { DatasourceDrivers } from '../drivers/datasource-drivers';
import { ModbusClientService } from './modbus-client.service';
import {
  isSerialPortAllowed,
  modbusEndpointKey,
  normalizeModbusConfig,
  ModbusConfigError,
} from './modbus-config';
import { ModbusError, toModbusError } from './modbus-errors';

function crc16(frame: Buffer): number {
  let crc = 0xffff;
  for (const byte of frame) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1)
      crc = crc & 1 ? (crc >> 1) ^ 0xa001 : crc >> 1;
  }
  return crc;
}

function withCrc(frame: Buffer): Buffer {
  const crc = Buffer.alloc(2);
  crc.writeUInt16LE(crc16(frame));
  return Buffer.concat([frame, crc]);
}

/**
 * A serial-to-TCP gateway with RTU devices behind it: answers FC03 (holding
 * registers) in RTU framing; register i of unit u holds u * 1000 + i. Units
 * not in `units` never answer.
 */
async function rtuGateway(units: number[]): Promise<{
  port: number;
  connections: () => number;
  requests: number[];
  close(): Promise<void>;
}> {
  const sockets = new Set<Socket>();
  let connections = 0;
  const requests: number[] = [];
  const server: Server = createServer((socket) => {
    connections += 1;
    sockets.add(socket);
    socket.on('error', () => undefined);
    socket.on('data', (frame) => {
      const unit = frame[0];
      requests.push(unit);
      if (!units.includes(unit) || frame[1] !== 3) return;
      const offset = frame.readUInt16BE(2);
      const quantity = frame.readUInt16BE(4);
      const body = Buffer.alloc(3 + quantity * 2);
      body[0] = unit;
      body[1] = 3;
      body[2] = quantity * 2;
      for (let i = 0; i < quantity; i += 1)
        body.writeUInt16BE(unit * 1000 + offset + i, 3 + i * 2);
      socket.write(withCrc(body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    port: (server.address() as AddressInfo).port,
    connections: () => connections,
    requests,
    close: () =>
      new Promise((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
      }),
  };
}

describe('Modbus RTU connection config', () => {
  it('normalizes a serial port with line defaults', () => {
    expect(
      normalizeModbusConfig({ path: '/dev/ttyUSB0' }, 'MODBUS_RTU'),
    ).toEqual({
      configVersion: 1,
      transport: 'RTU',
      path: '/dev/ttyUSB0',
      baudRate: 9600,
      dataBits: 8,
      parity: 'none',
      stopBits: 1,
      unitId: 1,
      timeoutMs: 3000,
      pollIntervalMs: 1000,
    });
  });

  it('defaults ASCII to 7 data bits and accepts text values', () => {
    expect(
      normalizeModbusConfig(
        {
          transport: 'ascii',
          path: 'COM3',
          baudRate: '19200',
          parity: 'EVEN',
          stopBits: 2,
          unitId: 17,
        },
        'MODBUS_RTU',
      ),
    ).toMatchObject({
      transport: 'ASCII',
      path: 'COM3',
      baudRate: 19200,
      dataBits: 7,
      parity: 'even',
      stopBits: 2,
      unitId: 17,
    });
  });

  it('keeps host and port for RTU over TCP', () => {
    const config = normalizeModbusConfig(
      { transport: 'RTU_OVER_TCP', host: '192.168.1.20', port: 4001 },
      'MODBUS_RTU',
    );
    expect(config).toMatchObject({
      transport: 'RTU_OVER_TCP',
      host: '192.168.1.20',
      port: 4001,
    });
    // The stored transport identifies an RTU config without its type.
    expect(normalizeModbusConfig(config)).toEqual(config);
  });

  it.each([
    [{ path: '' }, 'path'],
    [{ path: '/etc/passwd' }, 'path'],
    [{ path: '/dev/../etc/passwd' }, 'path'],
    [{ path: '/dev/ttyUSB0', baudRate: 12345 }, 'baudRate'],
    [{ path: '/dev/ttyUSB0', parity: 'mark' }, 'parity'],
    [{ path: '/dev/ttyUSB0', unitId: 0 }, 'unitId'],
    [{ path: '/dev/ttyUSB0', unitId: 248 }, 'unitId'],
    [{ transport: 'RTU_OVER_TCP', host: 'plc.local' }, 'host'],
    [{ transport: 'PROFIBUS', path: '/dev/ttyUSB0' }, 'transport'],
  ])('rejects %j (%s)', (config, field) => {
    let error: unknown;
    try {
      normalizeModbusConfig(config, 'MODBUS_RTU');
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ModbusConfigError);
    expect((error as ModbusConfigError).field).toBe(field);
  });

  it('identifies devices on one bus by unit', () => {
    const unit1 = modbusEndpointKey(
      { path: '/dev/ttyUSB0', unitId: 1 },
      'MODBUS_RTU',
    );
    const unit2 = modbusEndpointKey(
      { path: '/dev/ttyUSB0', unitId: 2 },
      'MODBUS_RTU',
    );
    expect(unit1).toBe('modbus-serial:///dev/ttyUSB0/1');
    expect(unit2).not.toBe(unit1);
    expect(
      modbusEndpointKey(
        { transport: 'RTU_OVER_TCP', host: '10.0.0.5', port: 4001 },
        'MODBUS_RTU',
      ),
    ).not.toBe(modbusEndpointKey({ host: '10.0.0.5', port: 4001 }));
  });

  it('matches serial ports against the allow-list', () => {
    expect(isSerialPortAllowed('/dev/ttyUSB1', '/dev/ttyUSB*')).toBe(true);
    expect(isSerialPortAllowed('/dev/ttyS0', '/dev/ttyUSB*,COM3')).toBe(false);
    expect(isSerialPortAllowed('COM3', '/dev/ttyUSB*, COM3')).toBe(true);
    expect(isSerialPortAllowed('/dev/ttyS0', '*')).toBe(true);
    expect(isSerialPortAllowed('/dev/ttyS0', '')).toBe(false);
  });

  it('maps serial port open failures', () => {
    expect(
      toModbusError(
        new Error('Error: No such file or directory, cannot open /dev/x'),
      ).code,
    ).toBe('PORT_NOT_FOUND');
    expect(
      toModbusError(
        new Error('Error Resource temporarily unavailable Cannot lock port'),
      ).code,
    ).toBe('PORT_BUSY');
  });
});

describe('Modbus RTU client', () => {
  const allowAll = new ConfigService({
    MODBUS_ALLOWED_HOSTS: '*',
    MODBUS_ALLOWED_SERIAL_PORTS: '/dev/ttyUSB*',
  });
  let client: ModbusClientService;

  beforeEach(() => {
    client = new ModbusClientService(allowAll);
  });
  afterEach(() => client.onModuleDestroy());

  it('reads several units of one gateway over a single socket', async () => {
    const gateway = await rtuGateway([1, 2]);
    try {
      const config = (unitId: number) =>
        normalizeModbusConfig(
          {
            transport: 'RTU_OVER_TCP',
            host: '127.0.0.1',
            port: gateway.port,
            unitId,
            timeoutMs: 500,
          },
          'MODBUS_RTU',
        );
      const [first, second] = await Promise.all([
        client.read(config(1), { area: 'HR', offset: 10, quantity: 2 }),
        client.read(config(2), { area: 'HR', offset: 0, quantity: 1 }),
      ]);
      expect(first.registers).toEqual([1010, 1011]);
      expect(second.registers).toEqual([2000]);
      expect(gateway.connections()).toBe(1);
      expect(gateway.requests).toEqual([1, 2]);
    } finally {
      await gateway.close();
    }
  });

  it('times out a unit that does not answer, keeping the bus usable', async () => {
    const gateway = await rtuGateway([1]);
    try {
      const config = (unitId: number) =>
        normalizeModbusConfig(
          {
            transport: 'RTU_OVER_TCP',
            host: '127.0.0.1',
            port: gateway.port,
            unitId,
            timeoutMs: 500,
          },
          'MODBUS_RTU',
        );
      await expect(
        client.read(config(9), { area: 'HR', offset: 0, quantity: 1 }),
      ).rejects.toMatchObject({ code: 'TIMEOUT' });
      const ok = await client.read(
        config(1),
        { area: 'HR', offset: 0, quantity: 1 },
        { ignoreBackoff: true },
      );
      expect(ok.registers).toEqual([1000]);
    } finally {
      await gateway.close();
    }
  });

  it('probes through the shared bus connection', async () => {
    const gateway = await rtuGateway([3]);
    try {
      const config = normalizeModbusConfig(
        {
          transport: 'RTU_OVER_TCP',
          host: '127.0.0.1',
          port: gateway.port,
          unitId: 3,
          timeoutMs: 500,
        },
        'MODBUS_RTU',
      );
      const probe = await client.probe(config, {
        area: 'HR',
        offset: 5,
        quantity: 1,
      });
      expect(probe.tcp.ok).toBe(true);
      expect(probe.read).toMatchObject({ ok: true, registers: [3005] });
      expect(gateway.connections()).toBe(1);
    } finally {
      await gateway.close();
    }
  });

  it('refuses serial ports outside the allow-list', async () => {
    const config = normalizeModbusConfig(
      { path: '/dev/ttyS0', timeoutMs: 500 },
      'MODBUS_RTU',
    );
    await expect(
      client.read(config, { area: 'HR', offset: 0, quantity: 1 }),
    ).rejects.toEqual(new ModbusError('PORT_NOT_ALLOWED'));
  });

  it('reports a missing serial port', async () => {
    const config = normalizeModbusConfig(
      { path: '/dev/ttyUSB_fine_missing', timeoutMs: 1000 },
      'MODBUS_RTU',
    );
    const probe = await client.probe(config);
    expect(probe.tcp.ok).toBe(false);
    expect(probe.tcp.error?.code).toBe('PORT_NOT_FOUND');
  });

  it('refuses a second line setup on an open serial port', async () => {
    const opened = normalizeModbusConfig(
      { path: '/dev/ttyUSB_fine_missing', baudRate: 9600, timeoutMs: 500 },
      'MODBUS_RTU',
    );
    const other = normalizeModbusConfig(
      { path: '/dev/ttyUSB_fine_missing', baudRate: 19200, timeoutMs: 500 },
      'MODBUS_RTU',
    );
    await client
      .read(opened, { area: 'HR', offset: 0, quantity: 1 })
      .catch(() => undefined);
    await expect(
      client.read(other, { area: 'HR', offset: 0, quantity: 1 }),
    ).rejects.toMatchObject({ code: 'CONFIG_ERROR' });
  });
});

describe('Datasource drivers', () => {
  const drivers = new DatasourceDrivers({});

  it('serves both Modbus types with one driver', () => {
    expect(drivers.for('modbus_rtu')).toBe(drivers.for('MODBUS_TCP'));
    expect(drivers.for('MODBUS_RTU')?.configHasSecrets).toBe(false);
  });

  it('validates RTU settings as a 400 with the field', () => {
    expect(() =>
      drivers.for('MODBUS_RTU')?.normalizeConfig('MODBUS_RTU', {
        path: '/dev/ttyUSB0',
        baudRate: 1,
      }),
    ).toThrow(
      expect.objectContaining({
        response: expect.objectContaining({
          code: 'MODBUS_CONFIG_INVALID',
          field: 'baudRate',
        }),
      }),
    );
  });

  it('leaves unknown protocols unsupported', () => {
    expect(drivers.for('PROFINET')).toBeUndefined();
  });
});
