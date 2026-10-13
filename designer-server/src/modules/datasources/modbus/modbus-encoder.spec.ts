import { MODBUS_BYTE_ORDERS, type ModbusDataType } from './modbus.constants';
import { modbusPointOf } from './modbus-address';
import { decodeRegisters, scaleValue } from './modbus-decoder';
import {
  encodeModbusWrite,
  encodeRegisters,
  ModbusValueError,
  toModbusBool,
  unscaleValue,
} from './modbus-encoder';

type RegisterType = Exclude<ModbusDataType, 'BOOL' | 'STRING'>;

describe('Modbus encoding', () => {
  const samples: Array<[RegisterType, number[]]> = [
    ['INT16', [0, 1, -1, -32768, 32767, -1234]],
    ['UINT16', [0, 1, 65535, 64302]],
    ['INT32', [0, -1, 123456, -2147483648, 2147483647]],
    ['UINT32', [0, 3_000_000_000, 4294967295]],
    ['FLOAT32', [0, 23.5, -1.1, 1e10, 3.141593]],
  ];

  it.each(samples)(
    'round-trips %s values in every byte order',
    (type, values) => {
      const orders =
        type === 'INT16' || type === 'UINT16'
          ? (['ABCD', 'BADC'] as const)
          : MODBUS_BYTE_ORDERS;
      for (const order of orders)
        for (const value of values)
          expect(
            decodeRegisters(encodeRegisters(value, type, order), type, order),
          ).toBe(value);
    },
  );

  it('produces the documented word layout', () => {
    expect(encodeRegisters(23.5, 'FLOAT32', 'ABCD')).toEqual([0x41bc, 0x0000]);
    expect(encodeRegisters(23.5, 'FLOAT32', 'CDAB')).toEqual([0x0000, 0x41bc]);
    expect(encodeRegisters(23.5, 'FLOAT32', 'BADC')).toEqual([0xbc41, 0x0000]);
    expect(encodeRegisters(23.5, 'FLOAT32', 'DCBA')).toEqual([0x0000, 0xbc41]);
    expect(encodeRegisters(-1234, 'INT16')).toEqual([64302]);
    expect(encodeRegisters(0x1234, 'UINT16', 'BADC')).toEqual([0x3412]);
    expect(encodeRegisters('12', 'INT16')).toEqual([12]);
  });

  it('rejects values that do not fit the type', () => {
    expect(() => encodeRegisters(32768, 'INT16')).toThrow(ModbusValueError);
    expect(() => encodeRegisters(-1, 'UINT16')).toThrow(ModbusValueError);
    expect(() => encodeRegisters(4294967296, 'UINT32')).toThrow(
      ModbusValueError,
    );
    expect(() => encodeRegisters(1.5, 'INT32')).toThrow(/integer/);
    expect(() => encodeRegisters('abc', 'FLOAT32')).toThrow(/finite/);
    expect(() => encodeRegisters(Number.NaN, 'FLOAT32')).toThrow(
      ModbusValueError,
    );
    expect(() => encodeRegisters(1e39, 'FLOAT32')).toThrow(/FLOAT32/);
  });

  it('inverts scaling', () => {
    expect(unscaleValue(12.3, 0.1)).toBe(123);
    expect(unscaleValue(20, 0.5, -10)).toBe(60);
    expect(scaleValue(unscaleValue(42.7, 0.1, 2), 0.1, 2)).toBe(42.7);
  });

  it('parses boolean inputs', () => {
    expect(toModbusBool(true)).toBe(true);
    expect(toModbusBool(0)).toBe(false);
    expect(toModbusBool(' ON ')).toBe(true);
    expect(toModbusBool('false')).toBe(false);
    expect(() => toModbusBool(2)).toThrow(ModbusValueError);
    expect(() => toModbusBool('maybe')).toThrow(ModbusValueError);
  });
});

describe('encodeModbusWrite', () => {
  const point = (address: string, dataType: string, modbus = {}) =>
    modbusPointOf({ address, dataType, config: { modbus } });

  it('writes a coil', () => {
    expect(encodeModbusWrite(point('CO:4', 'BOOL'), 1)).toEqual({
      area: 'CO',
      offset: 4,
      bit: true,
    });
  });

  it('writes scaled holding registers, rounded to the nearest step', () => {
    expect(
      encodeModbusWrite(point('HR:10', 'INT16', { scale: 0.1 }), 12.34),
    ).toEqual({ area: 'HR', offset: 10, registers: [123] });
    expect(
      encodeModbusWrite(
        point('HR:20', 'FLOAT32', { byteOrder: 'CDAB' }),
        '23.5',
      ),
    ).toEqual({ area: 'HR', offset: 20, registers: [0x0000, 0x41bc] });
    // Unscaled integers are not rounded.
    expect(() => encodeModbusWrite(point('HR:1', 'INT16'), 1.5)).toThrow(
      /integer/,
    );
  });

  it('refuses read-only areas', () => {
    expect(() => encodeModbusWrite(point('IR:0', 'INT16'), 1)).toThrow(
      /read-only/,
    );
    expect(() => encodeModbusWrite(point('DI:0', 'BOOL'), true)).toThrow(
      /read-only/,
    );
  });
});
