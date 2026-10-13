import {
  ModbusAddressError,
  assertModbusPoint,
  modbusPointOf,
  modbusValueKey,
  normalizeModbusDecoding,
  parseModbusAddress,
  parseModbusValueKey,
} from './modbus-address';
import {
  isModbusHostAllowed,
  modbusEndpointKey,
  normalizeModbusConfig,
} from './modbus-config';
import { decodeRegisters, scaleValue } from './modbus-decoder';
import { planModbusReads, type PlannedPoint } from './modbus-read-plan';
import { normalizeModbusTag } from './modbus-tag';
import { decodePoint } from './modbus-values';

function float32Words(value: number): [number, number] {
  const view = new DataView(new ArrayBuffer(4));
  view.setFloat32(0, value);
  return [view.getUint16(0), view.getUint16(2)];
}

describe('decodeRegisters', () => {
  it('decodes signed and unsigned 16-bit values', () => {
    expect(decodeRegisters([0xfb2e], 'INT16')).toBe(-1234);
    expect(decodeRegisters([0xfb2e], 'UINT16')).toBe(64302);
    expect(decodeRegisters([0x7fff], 'INT16')).toBe(32767);
    expect(decodeRegisters([0x8000], 'INT16')).toBe(-32768);
    expect(decodeRegisters([0xffff], 'UINT16')).toBe(65535);
  });

  it('swaps bytes of 16-bit values with BADC', () => {
    expect(decodeRegisters([0x3412], 'UINT16', 'BADC')).toBe(0x1234);
    expect(decodeRegisters([0x3412], 'UINT16', 'ABCD')).toBe(0x3412);
  });

  it('decodes 32-bit integers in every byte/word order', () => {
    // 0x11223344 = 287454020
    expect(decodeRegisters([0x1122, 0x3344], 'UINT32', 'ABCD')).toBe(287454020);
    expect(decodeRegisters([0x3344, 0x1122], 'UINT32', 'CDAB')).toBe(287454020);
    expect(decodeRegisters([0x2211, 0x4433], 'UINT32', 'BADC')).toBe(287454020);
    expect(decodeRegisters([0x4433, 0x2211], 'UINT32', 'DCBA')).toBe(287454020);
    expect(decodeRegisters([0xffff, 0xfffe], 'INT32', 'ABCD')).toBe(-2);
    expect(decodeRegisters([0xfffe, 0xffff], 'INT32', 'CDAB')).toBe(-2);
    expect(decodeRegisters([0xb2d0, 0x5e00], 'UINT32')).toBe(3_000_000_000);
    expect(decodeRegisters([0xb2d0, 0x5e00], 'INT32')).toBe(-1_294_967_296);
  });

  it('decodes FLOAT32 and rounds to float precision', () => {
    const [high, low] = float32Words(23.5);
    expect(decodeRegisters([high, low], 'FLOAT32')).toBe(23.5);
    expect(decodeRegisters([low, high], 'FLOAT32', 'CDAB')).toBe(23.5);
    const [h, l] = float32Words(1.1);
    expect(decodeRegisters([h, l], 'FLOAT32')).toBe(1.1);
    expect(decodeRegisters([0x7fc0, 0x0000], 'FLOAT32')).toBeNaN();
  });

  it('rejects missing or invalid registers', () => {
    expect(() => decodeRegisters([1], 'INT32')).toThrow(RangeError);
    expect(() => decodeRegisters([70000], 'UINT16')).toThrow(RangeError);
  });
});

describe('scaleValue', () => {
  it('applies scale and offset without float noise', () => {
    expect(scaleValue(3, 0.1)).toBe(0.3);
    expect(scaleValue(250, 0.1, -5)).toBe(20);
    expect(scaleValue(7)).toBe(7);
    expect(scaleValue(-1234, 0.01, 0)).toBe(-12.34);
  });
});

describe('Modbus addresses', () => {
  it('parses zero-based area offsets, not 4xxxx references', () => {
    expect(parseModbusAddress('HR:0')).toEqual({ area: 'HR', offset: 0 });
    expect(parseModbusAddress(' ir : 65535 ')).toEqual({
      area: 'IR',
      offset: 65535,
    });
    expect(() => parseModbusAddress('40001')).toThrow(ModbusAddressError);
    expect(() => parseModbusAddress('HR:65536')).toThrow(ModbusAddressError);
    expect(() => parseModbusAddress('XX:1')).toThrow(ModbusAddressError);
    expect(() => parseModbusAddress('HR:-1')).toThrow(ModbusAddressError);
  });

  it('checks type against area and the last register of 32-bit values', () => {
    expect(() =>
      assertModbusPoint({ area: 'CO', offset: 0 }, 'BOOL'),
    ).not.toThrow();
    expect(() => assertModbusPoint({ area: 'CO', offset: 0 }, 'INT16')).toThrow(
      /BOOL/,
    );
    expect(() => assertModbusPoint({ area: 'HR', offset: 0 }, 'BOOL')).toThrow(
      /Registers/,
    );
    expect(() =>
      assertModbusPoint({ area: 'HR', offset: 65534 }, 'FLOAT32'),
    ).not.toThrow();
    expect(() =>
      assertModbusPoint({ area: 'HR', offset: 65535 }, 'FLOAT32'),
    ).toThrow(/65536/);
  });

  it('validates decoding options', () => {
    expect(normalizeModbusDecoding(undefined, 'INT16')).toEqual({
      configVersion: 1,
      byteOrder: 'ABCD',
      scale: 1,
      valueOffset: 0,
    });
    expect(() =>
      normalizeModbusDecoding({ byteOrder: 'CDAB' }, 'INT16'),
    ).toThrow(/byteOrder/);
    expect(() => normalizeModbusDecoding({ scale: 0 }, 'INT16')).toThrow(
      /scale/,
    );
    expect(() => normalizeModbusDecoding({ scale: 'abc' }, 'INT16')).toThrow(
      /scale/,
    );
    expect(
      normalizeModbusDecoding({ scale: 5, byteOrder: 'BADC' }, 'BOOL'),
    ).toEqual(expect.objectContaining({ scale: 1, byteOrder: 'ABCD' }));
  });

  it('round-trips value keys and isolates decodings', () => {
    const point = modbusPointOf({
      address: 'HR:10',
      dataType: 'float32',
      config: { modbus: { byteOrder: 'CDAB', scale: 0.1, valueOffset: -2 } },
    });
    const key = modbusValueKey(point);
    expect(key).toBe('mb|HR|10|FLOAT32|CDAB|0.1|-2');
    expect(parseModbusValueKey(key)).toEqual(point);
    expect(parseModbusValueKey('mb|invalid|x')).toBeNull();
    expect(parseModbusValueKey('mb|HR|65535|FLOAT32|ABCD|1|0')).toBeNull();
  });

  it('normalizes a stored tag (canonical address, derived identity, READ default)', () => {
    expect(
      normalizeModbusTag({
        address: 'hr:100',
        dataType: 'int32',
        metadata: { modbus: { byteOrder: 'CDAB' }, description: 'x' },
      }),
    ).toEqual({
      address: 'HR:100',
      dataType: 'INT32',
      access: 'READ',
      externalId: 'HR:100:INT32',
      config: {
        description: 'x',
        modbus: {
          configVersion: 1,
          byteOrder: 'CDAB',
          scale: 1,
          valueOffset: 0,
        },
      },
    });
  });

  it('allows writable access on coils and holding registers only', () => {
    expect(
      normalizeModbusTag({
        address: 'HR:1',
        dataType: 'INT16',
        access: 'read_write',
      }).access,
    ).toBe('READ_WRITE');
    expect(
      normalizeModbusTag({ address: 'CO:3', dataType: 'BOOL', access: 'WRITE' })
        .access,
    ).toBe('WRITE');
    for (const address of ['IR:1', 'DI:1'])
      expect(() =>
        normalizeModbusTag({
          address,
          dataType: address.startsWith('DI') ? 'BOOL' : 'INT16',
          access: 'READ_WRITE',
        }),
      ).toThrow(/read-only/);
    expect(() =>
      normalizeModbusTag({ address: 'HR:1', dataType: 'INT16', access: 'ALL' }),
    ).toThrow(/access must be one of/);
  });
});

describe('Modbus connection config', () => {
  it('applies defaults and validates ranges', () => {
    expect(normalizeModbusConfig({ host: '192.168.1.10' })).toEqual({
      configVersion: 1,
      host: '192.168.1.10',
      port: 502,
      unitId: 1,
      timeoutMs: 3000,
      pollIntervalMs: 1000,
    });
    expect(() => normalizeModbusConfig({})).toThrow(/host is required/);
    expect(() => normalizeModbusConfig({ host: 'plc.local' })).toThrow(/IPv4/);
    expect(() => normalizeModbusConfig({ host: '192.168.1.256' })).toThrow(
      /IPv4/,
    );
    expect(() => normalizeModbusConfig({ host: '10.0.0.1', port: 0 })).toThrow(
      /port/,
    );
    expect(() =>
      normalizeModbusConfig({ host: '10.0.0.1', port: 70000 }),
    ).toThrow(/port/);
    expect(() =>
      normalizeModbusConfig({ host: '10.0.0.1', port: 1.5 }),
    ).toThrow(/port/);
    expect(() =>
      normalizeModbusConfig({ host: '10.0.0.1', unitId: 256 }),
    ).toThrow(/unitId/);
    expect(() =>
      normalizeModbusConfig({ host: '10.0.0.1', timeoutMs: 100 }),
    ).toThrow(/timeoutMs/);
    expect(() =>
      normalizeModbusConfig({ host: '10.0.0.1', pollIntervalMs: 500 }),
    ).toThrow(/pollIntervalMs/);
    expect(normalizeModbusConfig({ host: '10.0.0.1', unitId: 0 }).unitId).toBe(
      0,
    );
  });

  it('reads legacy tcp:// endpoints and drops them', () => {
    expect(
      normalizeModbusConfig({ endpoint: 'tcp://192.168.1.10:1502' }),
    ).toEqual(expect.objectContaining({ host: '192.168.1.10', port: 1502 }));
    expect(
      normalizeModbusConfig({ endpoint: 'tcp://10.0.0.5' }),
    ).not.toHaveProperty('endpoint');
    // host/port win over a stale endpoint.
    expect(
      normalizeModbusConfig({
        endpoint: 'tcp://10.0.0.5:502',
        host: '10.0.0.6',
        port: 503,
      }),
    ).toEqual(expect.objectContaining({ host: '10.0.0.6', port: 503 }));
  });

  it('identifies endpoints by host, port and unit', () => {
    expect(modbusEndpointKey({ host: '10.0.0.1' })).toBe(
      'modbus-tcp://10.0.0.1:502/1',
    );
    expect(modbusEndpointKey({ host: '10.0.0.1', unitId: 2 })).toBe(
      'modbus-tcp://10.0.0.1:502/2',
    );
    expect(modbusEndpointKey({ endpoint: 'opc.tcp://x' })).toBeNull();
  });

  it('applies the host policy (exact, CIDR, *)', () => {
    expect(isModbusHostAllowed('127.0.0.1', '127.0.0.1')).toBe(true);
    expect(isModbusHostAllowed('127.0.0.1', 'localhost')).toBe(true);
    expect(isModbusHostAllowed('192.168.1.10', '127.0.0.1')).toBe(false);
    expect(isModbusHostAllowed('192.168.1.10', '192.168.1.0/24')).toBe(true);
    expect(isModbusHostAllowed('192.168.2.10', '192.168.1.0/24')).toBe(false);
    expect(isModbusHostAllowed('10.1.2.3', '10.0.0.0/8, 127.0.0.1')).toBe(true);
    expect(isModbusHostAllowed('8.8.8.8', '*')).toBe(true);
    expect(isModbusHostAllowed('8.8.8.8', '')).toBe(false);
  });
});

describe('planModbusReads', () => {
  const item = (
    area: 'HR' | 'CO',
    offset: number,
    dataType: 'INT16' | 'FLOAT32' | 'BOOL',
  ): PlannedPoint => {
    const point = modbusPointOf({
      address: `${area}:${offset}`,
      dataType,
      config: {},
    });
    return { key: modbusValueKey(point), point };
  };

  it('merges only touching or overlapping ranges', () => {
    const blocks = planModbusReads([
      item('HR', 0, 'INT16'),
      item('HR', 1, 'FLOAT32'), // 1-2
      item('HR', 3, 'INT16'),
      item('HR', 5, 'INT16'), // gap at 4: separate request
      item('HR', 2, 'INT16'), // overlaps the FLOAT32
    ]);
    expect(
      blocks.map((b) => [b.area, b.offset, b.quantity, b.points.length]),
    ).toEqual([
      ['HR', 0, 4, 4],
      ['HR', 5, 1, 1],
    ]);
  });

  it('never reads a 32-bit value as two values or past the protocol limit', () => {
    const many = Array.from({ length: 130 }, (_, i) => item('HR', i, 'INT16'));
    const blocks = planModbusReads(many);
    expect(blocks.map((b) => [b.offset, b.quantity])).toEqual([
      [0, 125],
      [125, 5],
    ]);
    const floats = planModbusReads(
      [item('HR', 124, 'FLOAT32'), item('HR', 0, 'INT16')],
      {
        maxRegisters: 125,
      },
    );
    // 0 and 124-125 are not adjacent: no read of 1..123.
    expect(floats.map((b) => [b.offset, b.quantity])).toEqual([
      [0, 1],
      [124, 2],
    ]);
  });

  it('keeps areas apart and reads isolated keys alone', () => {
    const a = item('HR', 0, 'INT16');
    const b = item('HR', 1, 'INT16');
    const c = item('CO', 0, 'BOOL');
    const blocks = planModbusReads([a, b, c], { isolated: new Set([b.key]) });
    expect(blocks.map((x) => [x.area, x.offset, x.quantity])).toEqual(
      expect.arrayContaining([
        ['HR', 1, 1],
        ['HR', 0, 1],
        ['CO', 0, 1],
      ]),
    );
    expect(blocks).toHaveLength(3);
  });
});

describe('decodePoint', () => {
  it('decodes a point inside a block and applies scaling', () => {
    const point = modbusPointOf({
      address: 'HR:11',
      dataType: 'INT16',
      config: { modbus: { scale: 0.1 } },
    });
    expect(decodePoint(point, { registers: [0, 0xff38] }, 10)).toEqual({
      rawValue: -200,
      value: -20,
      quality: 'GOOD',
    });
  });

  it('reports NaN floats as invalid instead of a number', () => {
    const point = modbusPointOf({
      address: 'HR:0',
      dataType: 'FLOAT32',
      config: {},
    });
    expect(decodePoint(point, { registers: [0x7fc0, 0] }, 0)).toEqual({
      rawValue: null,
      value: null,
      quality: 'BAD_INVALID_VALUE',
    });
  });
});
