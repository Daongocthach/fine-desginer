/**
 * Local Modbus TCP simulator for development and tests. It answers standard
 * reads (FC1-4) for addresses 0..999 of every area and refuses any other
 * address with exception 2 (illegal data address), like a PLC whose mapping
 * only covers part of the address space.
 *
 *   pnpm modbus:simulator                 # 127.0.0.1:5020
 *   MODBUS_SIM_PORT=1502 pnpm modbus:simulator
 *
 * Seeded values (zero-based offsets):
 *   HR 0      INT16  1234           HR 1   INT16 -1234
 *   HR 2      UINT16 65000
 *   HR 10-11  FLOAT32 23.5   ABCD   HR 20-21 FLOAT32 23.5 CDAB (low word first)
 *   HR 30-31  INT32 123456   CDAB   HR 40-41 UINT32 3000000000 ABCD
 *   HR 100    UINT16 counter (+1 per second)
 *   IR 0      INT16 temperature x10 (sine wave around 25.0 °C)
 *   CO 0..7   alternating bits; CO 8 toggles every second
 *   DI 0..7   bit i = (i % 3 === 0)
 */
import { ServerTCP } from 'modbus-serial';
import { createServer, type AddressInfo } from 'node:net';

/** A free TCP port (ServerTCP treats port 0 as its default 502). */
async function freePort(host: string): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, host, resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}

export interface ModbusSimulatorOptions {
  host?: string;
  /** 0 picks a free port. */
  port?: number;
  /** Highest address answered in every area. */
  lastAddress?: number;
  /** Delay before every register answer, ms. */
  delayMs?: number;
  /** Never answer (a TCP port that does not speak Modbus in time). */
  silent?: boolean;
  /** Advance the counter/toggle values every second. */
  animate?: boolean;
}

export interface ModbusSimulator {
  host: string;
  port: number;
  holding: Map<number, number>;
  input: Map<number, number>;
  coils: Map<number, boolean>;
  discrete: Map<number, boolean>;
  /** Register block requests received: [area, offset, quantity]. */
  requests: Array<[string, number, number]>;
  /** Highest number of register requests handled at the same time. */
  maxConcurrent: number;
  setSilent(silent: boolean): void;
  setDelay(ms: number): void;
  close(): Promise<void>;
}

class IllegalAddress extends Error {
  modbusErrorCode = 0x02;
}

function words32(value: number, order: 'ABCD' | 'CDAB', float = false) {
  const view = new DataView(new ArrayBuffer(4));
  if (float) view.setFloat32(0, value);
  else if (value < 0) view.setInt32(0, value);
  else view.setUint32(0, value);
  const high = view.getUint16(0);
  const low = view.getUint16(2);
  return order === 'ABCD' ? [high, low] : [low, high];
}

export async function startModbusSimulator(
  options: ModbusSimulatorOptions = {},
): Promise<ModbusSimulator> {
  const host = options.host ?? '127.0.0.1';
  const lastAddress = options.lastAddress ?? 999;
  let silent = options.silent ?? false;
  let delayMs = options.delayMs ?? 0;
  let active = 0;

  const holding = new Map<number, number>();
  const input = new Map<number, number>();
  const coils = new Map<number, boolean>();
  const discrete = new Map<number, boolean>();
  holding.set(0, 1234);
  holding.set(1, -1234 & 0xffff);
  holding.set(2, 65000);
  words32(23.5, 'ABCD', true).forEach((w, i) => holding.set(10 + i, w));
  words32(23.5, 'CDAB', true).forEach((w, i) => holding.set(20 + i, w));
  words32(123456, 'CDAB').forEach((w, i) => holding.set(30 + i, w));
  words32(3_000_000_000, 'ABCD').forEach((w, i) => holding.set(40 + i, w));
  holding.set(100, 0);
  input.set(0, 250);
  for (let i = 0; i < 8; i += 1) {
    coils.set(i, i % 2 === 0);
    discrete.set(i, i % 3 === 0);
  }

  const simulator: Omit<ModbusSimulator, 'host' | 'port' | 'close'> = {
    holding,
    input,
    coils,
    discrete,
    requests: [],
    maxConcurrent: 0,
    setSilent: (value) => {
      silent = value;
    },
    setDelay: (value) => {
      delayMs = value;
    },
  };

  const registers =
    (area: string, memory: Map<number, number>) =>
    (
      address: number,
      length: number,
      _unit: number,
      callback: (error: Error | null, values: number[]) => void,
    ) => {
      simulator.requests.push([area, address, length]);
      if (silent) return;
      if (address + length - 1 > lastAddress) {
        callback(new IllegalAddress('Illegal data address'), []);
        return;
      }
      active += 1;
      simulator.maxConcurrent = Math.max(simulator.maxConcurrent, active);
      const values = Array.from(
        { length },
        (_, i) => memory.get(address + i) ?? 0,
      );
      setTimeout(() => {
        active -= 1;
        callback(null, values);
      }, delayMs);
    };
  const single =
    (area: string, memory: Map<number, number>) =>
    (
      address: number,
      unit: number,
      callback: (error: Error | null, value: number) => void,
    ) =>
      registers(area, memory)(address, 1, unit, (error, values) =>
        callback(error, values[0] ?? 0),
      );
  const bit =
    (memory: Map<number, boolean>) =>
    (
      address: number,
      _unit: number,
      callback: (error: Error | null, value: boolean) => void,
    ) => {
      if (silent) return;
      if (address > lastAddress) {
        callback(new IllegalAddress('Illegal data address'), false);
        return;
      }
      callback(null, memory.get(address) ?? false);
    };

  const server = new ServerTCP(
    {
      getHoldingRegister: single('HR', holding),
      getMultipleHoldingRegisters: registers('HR', holding),
      getInputRegister: single('IR', input),
      getMultipleInputRegisters: registers('IR', input),
      getCoil: bit(coils),
      getDiscreteInput: bit(discrete),
      setRegister: (
        address: number,
        value: number,
        _unit: number,
        callback: (error: Error | null) => void,
      ) => {
        if (silent) return;
        if (address > lastAddress) {
          callback(new IllegalAddress('Illegal data address'));
          return;
        }
        holding.set(address, value & 0xffff);
        callback(null);
      },
      setCoil: (
        address: number,
        value: boolean,
        _unit: number,
        callback: (error: Error | null) => void,
      ) => {
        if (silent) return;
        if (address > lastAddress) {
          callback(new IllegalAddress('Illegal data address'));
          return;
        }
        coils.set(address, value);
        callback(null);
      },
    },
    { host, port: options.port || (await freePort(host)), unitID: 255 },
  );
  server.on('socketError', () => undefined);
  await new Promise<void>((resolve, reject) => {
    server.on('initialized', () => resolve());
    server.on('serverError', (error) =>
      reject(error ?? new Error('server error')),
    );
  });
  const address = (
    server as unknown as { _server: { address(): AddressInfo } }
  )._server.address();

  let tick: NodeJS.Timeout | undefined;
  if (options.animate) {
    let seconds = 0;
    tick = setInterval(() => {
      seconds += 1;
      holding.set(100, (holding.get(100)! + 1) & 0xffff);
      input.set(0, Math.round(250 + 50 * Math.sin(seconds / 10)) & 0xffff);
      coils.set(8, seconds % 2 === 0);
    }, 1_000);
  }

  // The same object, so counters updated by the handlers stay visible.
  return Object.assign(simulator, {
    host,
    port: address.port,
    close: () =>
      new Promise<void>((resolve) => {
        clearInterval(tick);
        const sockets = (
          server as unknown as { socks: Map<{ destroy(): void }, unknown> }
        ).socks;
        for (const socket of sockets.keys()) socket.destroy();
        server.close(() => resolve());
      }),
  });
}

if (require.main === module) {
  const port = Number(process.env.MODBUS_SIM_PORT ?? 5020);
  const host = process.env.MODBUS_SIM_HOST ?? '127.0.0.1';
  void startModbusSimulator({ host, port, animate: true }).then((sim) => {
    console.log(
      `Modbus TCP simulator on ${sim.host}:${sim.port} (unit ID: any, addresses 0..999). Ctrl+C to stop.`,
    );
    const stop = () => void sim.close().then(() => process.exit(0));
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  });
}
