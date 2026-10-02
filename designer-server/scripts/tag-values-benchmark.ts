/**
 * Performance test for live tag values (OPC UA subscription -> store -> WebSocket push).
 *
 *   pnpm bench:tag-values [--mode=pipeline|e2e] [options]
 *
 * pipeline (default): no database or login needed. Starts in this process a
 *   real OPC UA server with --tags variables, the real collector, store, hub
 *   and WebSocket gateway on a random port, and connects --clients real
 *   WebSocket clients that subscribe to every tag. Each changed value is the
 *   time it was written on the "PLC", so latency is measured exactly.
 *   Note: server and clients share this process, so CPU and event-loop
 *   figures include the clients' JSON parsing.
 *
 * e2e: against a running API (pnpm start:dev). Logs in with BENCH_USERNAME /
 *   BENCH_PASSWORD (env, never stored), subscribes --clients connections to
 *   up to --tags tags of --project, and optionally samples the API process
 *   (--server-pid). Latency uses the PLC source timestamps, so it is only
 *   meaningful when the PLC/simulator clock matches this machine.
 *
 * Options:
 *   --tags=10000            tags per subscription (max MAX_WATCHED_TAGS = 100000)
 *   --clients=20            WebSocket connections
 *   --duration=30           measured seconds (after warm-up)
 *   --warmup=5              seconds before measuring
 *   --change-ratio=0.29     pipeline: share of tags changed per change interval
 *   --change-interval=1000  pipeline: ms between changes
 *   --polling               pipeline: OPC UA polling instead of subscriptions
 *   --redis=redis://...     pipeline: use Redis (isolated key prefix, cleaned up)
 *   --base-url=http://localhost:3000   e2e
 *   --origin=http://localhost:5173     e2e: Origin header (must be in CORS_ORIGINS)
 *   --project=<uuid>        e2e: project whose tags are subscribed
 *   --consumer=auto|designer|runtime   e2e: auto = runtime if the project runs
 *   --server-pid=<pid>      e2e: sample CPU/RSS of the API process
 *   --compare-http          also time POST /tag-values for the same tags
 *   --max-p95-ms=<n>        exit 1 if the p95 latency is higher
 *   --json=<file>           also write the result as JSON
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { DataType, OPCUAServer, Variant } from 'node-opcua';
import { WebSocket } from 'ws';
import { PrismaService } from '../src/database/prisma.service';
import { RedisService } from '../src/database/redis.service';
import { JwtStrategy } from '../src/modules/auth/jwt.strategy';
import { OpcUaClientService } from '../src/modules/datasources/opc-ua-client.service';
import { TagMetadataCache } from '../src/modules/datasources/tag-metadata-cache.service';
import { TagValueCollector } from '../src/modules/datasources/tag-value-collector.service';
import { TagValueStore } from '../src/modules/datasources/tag-value-store.service';
import { TagValuesHub } from '../src/modules/datasources/tag-values-hub.service';
import {
  MAX_WATCHED_TAGS,
  TAG_VALUES_WS_PATH,
} from '../src/modules/datasources/tag-values.constants';
import { TagValuesGateway } from '../src/modules/datasources/tag-values.gateway';
import { TagValuesService } from '../src/modules/datasources/tag-values.service';

// ---------------------------------------------------------------- options

const args = new Map(
  process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, '').split('=');
    return [key, rest.length ? rest.join('=') : 'true'] as const;
  }),
);
const option = (name: string, fallback: string) => args.get(name) ?? fallback;
const number = (name: string, fallback: number) => {
  const value = Number(option(name, String(fallback)));
  if (!Number.isFinite(value) || value < 0)
    throw new Error(`--${name} must be a non-negative number`);
  return value;
};

const options = {
  mode: option('mode', 'pipeline'),
  tags: Math.min(number('tags', 10_000), MAX_WATCHED_TAGS),
  clients: Math.max(1, number('clients', 20)),
  duration: number('duration', 30),
  warmup: number('warmup', 5),
  changeRatio: Math.min(1, number('change-ratio', 0.29)),
  changeInterval: Math.max(50, number('change-interval', 1_000)),
  polling: args.has('polling'),
  redis: args.get('redis'),
  baseUrl: option('base-url', 'http://localhost:3000').replace(/\/$/, ''),
  origin: option('origin', 'http://localhost:5173'),
  project: args.get('project'),
  consumer: option('consumer', 'auto'),
  serverPid: args.get('server-pid'),
  compareHttp: args.has('compare-http'),
  maxP95: args.has('max-p95-ms') ? number('max-p95-ms', 0) : undefined,
  json: args.get('json'),
};
if (!['pipeline', 'e2e'].includes(options.mode))
  throw new Error('--mode must be pipeline or e2e');

// ---------------------------------------------------------------- metrics

/** Millisecond histogram (1 ms buckets up to 60 s), cheap for millions of samples. */
class Histogram {
  private readonly buckets = new Uint32Array(60_001);
  count = 0;
  private sum = 0;
  max = 0;

  add(ms: number): void {
    const value = Math.max(0, ms);
    this.buckets[Math.min(Math.round(value), this.buckets.length - 1)] += 1;
    this.count += 1;
    this.sum += value;
    if (value > this.max) this.max = value;
  }

  percentile(p: number): number {
    if (!this.count) return 0;
    const target = Math.ceil((p / 100) * this.count);
    let seen = 0;
    for (let ms = 0; ms < this.buckets.length; ms += 1) {
      seen += this.buckets[ms];
      if (seen >= target) return ms;
    }
    return this.max;
  }

  summary() {
    return {
      samples: this.count,
      mean: this.count ? round(this.sum / this.count) : 0,
      p50: this.percentile(50),
      p95: this.percentile(95),
      p99: this.percentile(99),
      max: Math.round(this.max),
    };
  }
}

interface ClientStats {
  snapshotMs?: number;
  snapshotBytes: number;
  snapshotTags: number;
  deltas: number;
  values: number;
  messageBytes: number;
  wireBytes: number;
  errors: string[];
}

const round = (value: number, digits = 1) =>
  Math.round(value * 10 ** digits) / 10 ** digits;
const kB = (bytes: number) => round(bytes / 1024);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One subscriber. `latencyOf` turns a reading into "ms since the value
 * changed at the source", or undefined when that is not known.
 */
class BenchClient {
  readonly stats: ClientStats = {
    snapshotBytes: 0,
    snapshotTags: 0,
    deltas: 0,
    values: 0,
    messageBytes: 0,
    wireBytes: 0,
    errors: [],
  };
  measuring = false;
  private socket?: WebSocket;
  private tcp?: Socket;
  private wireAtStart = 0;
  private snapshot?: () => void;

  constructor(
    private readonly url: string,
    private readonly origin: string,
    private readonly latency: Histogram,
    private readonly latencyOf: (
      reading: Reading,
      now: number,
    ) => number | undefined,
  ) {}

  /** Connects, authenticates, subscribes; resolves on the snapshot. */
  async start(
    token: string,
    subscribe: Record<string, unknown>,
  ): Promise<void> {
    const started = performance.now();
    const socket = new WebSocket(this.url, {
      headers: { origin: this.origin },
      perMessageDeflate: true,
    });
    this.socket = socket;
    socket.on('upgrade', (response) => (this.tcp = response.socket as Socket));
    socket.on('message', (data) => this.receive(String(data), started));
    socket.on('close', (code, reason) => {
      if (code !== 1000 && code !== 1005)
        this.stats.errors.push(`closed ${code} ${String(reason)}`);
      this.snapshot?.();
    });
    socket.on('error', (error) => {
      this.stats.errors.push(error.message);
      this.snapshot?.();
    });
    await new Promise<void>((resolve, reject) => {
      socket.once('open', () => resolve());
      socket.once('error', reject);
    });
    const ready = new Promise<void>((resolve) => (this.snapshot = resolve));
    socket.send(JSON.stringify({ type: 'auth', token }));
    socket.send(JSON.stringify({ type: 'subscribe', ...subscribe }));
    await ready;
  }

  beginMeasuring(): void {
    this.measuring = true;
    this.wireAtStart = this.tcp?.bytesRead ?? 0;
    Object.assign(this.stats, { deltas: 0, values: 0, messageBytes: 0 });
  }

  endMeasuring(): void {
    this.measuring = false;
    this.stats.wireBytes = (this.tcp?.bytesRead ?? 0) - this.wireAtStart;
  }

  close(): void {
    this.socket?.close(1000);
  }

  private receive(text: string, started: number): void {
    const now = Date.now();
    const message = JSON.parse(text) as {
      type: string;
      values?: Record<string, Reading>;
      message?: string;
    };
    if (message.type === 'snapshot') {
      this.stats.snapshotMs ??= performance.now() - started;
      this.stats.snapshotBytes = text.length;
      this.stats.snapshotTags = Object.keys(message.values ?? {}).length;
      this.snapshot?.();
      return;
    }
    if (message.type === 'error') {
      this.stats.errors.push(message.message ?? 'error');
      this.snapshot?.();
      return;
    }
    if (message.type !== 'delta' || !this.measuring) return;
    this.stats.deltas += 1;
    this.stats.messageBytes += text.length;
    for (const reading of Object.values(message.values ?? {})) {
      this.stats.values += 1;
      const ms = this.latencyOf(reading, now);
      if (ms !== undefined) this.latency.add(ms);
    }
  }
}

interface Reading {
  value: unknown;
  quality: string;
  timestamp: string;
}

/** CPU% / RSS of a process (this one, or another by PID via ps). */
class ProcessSampler {
  private readonly cpu: number[] = [];
  private readonly rss: number[] = [];
  private timer?: NodeJS.Timeout;
  private last = { usage: process.cpuUsage(), at: performance.now() };

  constructor(private readonly pid?: string) {}

  start(): void {
    this.last = { usage: process.cpuUsage(), at: performance.now() };
    this.timer = setInterval(() => this.sample(), 1_000);
  }

  stop() {
    clearInterval(this.timer);
    const avg = (list: number[]) =>
      list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
    return {
      cpuPercentAvg: round(avg(this.cpu)),
      cpuPercentMax: round(Math.max(0, ...this.cpu)),
      rssMbMax: round(Math.max(0, ...this.rss)),
    };
  }

  private sample(): void {
    if (this.pid) {
      try {
        const [cpu, rss] = execFileSync('ps', [
          '-o',
          '%cpu=,rss=',
          '-p',
          this.pid,
        ])
          .toString()
          .trim()
          .split(/\s+/)
          .map(Number);
        this.cpu.push(cpu);
        this.rss.push(rss / 1024);
      } catch {
        // Process gone or ps unavailable: keep the samples so far.
      }
      return;
    }
    const usage = process.cpuUsage(this.last.usage);
    const at = performance.now();
    this.cpu.push(
      ((usage.user + usage.system) / 1000 / (at - this.last.at)) * 100,
    );
    this.rss.push(process.memoryUsage().rss / 1024 / 1024);
    this.last = { usage: process.cpuUsage(), at };
  }
}

// ---------------------------------------------------------------- pipeline

interface Target {
  wsUrl: string;
  origin: string;
  token: string;
  subscribe: Record<string, unknown>;
  latencyOf: (reading: Reading, now: number) => number | undefined;
  /** POST /tag-values for the same tags: response bytes and ms. */
  httpRead?: () => Promise<{ bytes: number; ms: number }>;
  sampler: ProcessSampler;
  describe: Record<string, unknown>;
  stop: () => Promise<void>;
}

async function pipelineTarget(): Promise<Target> {
  // The library logs every OPC UA/collector event; keep the report readable.
  Logger.overrideLogger(['error']);
  const count = options.tags;
  const opcPort = 48_000 + Math.floor(Math.random() * 1_000);
  const values = new Float64Array(count);
  const server = new OPCUAServer({
    port: opcPort,
    hostname: '127.0.0.1',
    resourcePath: '/UA/Bench',
    allowAnonymous: true,
  });
  await server.initialize();
  const addressSpace = server.engine.addressSpace!;
  const namespace = addressSpace.getOwnNamespace();
  const folder = namespace.addObject({
    organizedBy: addressSpace.rootFolder.objects,
    browseName: 'Bench',
  });
  for (let index = 0; index < count; index += 1) {
    namespace.addVariable({
      componentOf: folder,
      browseName: `Tag${index}`,
      nodeId: `ns=1;s=Bench.${index}`,
      dataType: 'Double',
      value: {
        get: () =>
          new Variant({ dataType: DataType.Double, value: values[index] }),
      },
    });
  }
  await server.start();

  // Each change writes the current time, so a client knows how old it is.
  const perChange = Math.max(1, Math.round(count * options.changeRatio));
  let next = 0;
  const changer = setInterval(() => {
    const now = Date.now();
    for (let n = 0; n < perChange; n += 1) {
      values[next] = now;
      next = (next + 1) % count;
    }
  }, options.changeInterval);

  const projectId = randomUUID();
  const datasourceId = randomUUID();
  const datasource = {
    type: 'OPC_UA',
    config: { endpoint: `opc.tcp://127.0.0.1:${opcPort}/UA/Bench` },
  };
  const tags = Array.from({ length: count }, (_, index) => ({
    id: randomUUID(),
    datasourceId,
    address: `ns=1;s=Bench.${index}`,
    dataType: 'DOUBLE',
    config: {},
    datasource,
  }));
  // Only what the pipeline reads; no database is involved.
  const prisma = {
    project: {
      findUnique: () => Promise.resolve({ status: 'RUNNING' }),
      findMany: () => Promise.resolve([{ id: projectId, status: 'RUNNING' }]),
    },
    tag: { findMany: () => Promise.resolve(tags) },
    datasource: { findUnique: () => Promise.resolve(datasource) },
  } as unknown as PrismaService;

  const secret = randomUUID() + randomUUID();
  const settings: Record<string, unknown> = {
    OPC_UA_ALLOWED_HOSTS: '*',
    OPC_UA_SUBSCRIPTIONS_ENABLED: !options.polling,
    CORS_ORIGINS: 'http://bench.local',
    JWT_SECRET: secret,
    REDIS_URL: options.redis,
    REDIS_KEY_PREFIX: `bench:${randomUUID().slice(0, 8)}:`,
  };
  const config = {
    get: (key: string, fallback?: unknown) => settings[key] ?? fallback,
    getOrThrow: (key: string) => settings[key],
  } as unknown as ConfigService;

  const redis = new RedisService(config);
  await redis.onModuleInit();
  if (options.redis && !redis.ready)
    throw new Error(`Redis at ${options.redis} is not reachable`);
  const opcUa = new OpcUaClientService(config);
  const store = new TagValueStore(redis);
  const collector = new TagValueCollector(prisma, opcUa, store, config);
  const metadata = new TagMetadataCache(prisma);
  const service = new TagValuesService(prisma, store, collector, metadata);
  const hub = new TagValuesHub(prisma, store, service, metadata);
  const http: Server = createServer();
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  const jwt = new JwtService({ secret });
  const gateway = new TagValuesGateway(
    {
      httpAdapter: { getHttpServer: () => http },
    } as unknown as HttpAdapterHost,
    config,
    jwt,
    {
      validate: () =>
        Promise.resolve({
          id: 'bench',
          username: 'bench',
          role: 'ADMIN',
          sessionId: 'bench',
        }),
    } as unknown as JwtStrategy,
    prisma,
    hub,
  );
  collector.onModuleInit();
  hub.onModuleInit();
  gateway.onApplicationBootstrap();
  const token = await jwt.signAsync(
    { sub: 'bench', username: 'bench', role: 'ADMIN', sid: 'bench' },
    {
      expiresIn: '1h',
      issuer: 'fine-designer-server',
      audience: 'fine-designer-api',
    },
  );
  const tagIds = tags.map((tag) => tag.id);

  return {
    wsUrl: `ws://127.0.0.1:${(http.address() as AddressInfo).port}${TAG_VALUES_WS_PATH}`,
    origin: 'http://bench.local',
    token,
    subscribe: { projectId, tagIds, mode: 'live', consumer: 'runtime' },
    latencyOf: (reading, now) =>
      typeof reading.value === 'number' && reading.value > 0
        ? now - reading.value
        : undefined,
    httpRead: async () => {
      const started = performance.now();
      const response = await service.read(projectId, {
        tagIds,
        mode: 'live',
        consumer: 'runtime',
      });
      const ms = performance.now() - started;
      return { bytes: JSON.stringify(response).length, ms };
    },
    sampler: new ProcessSampler(),
    describe: {
      source: 'in-process node-opcua server',
      reader: options.polling ? 'polling (1 s)' : 'OPC UA subscription',
      store: options.redis ? 'Redis' : 'memory',
      changedPerInterval: perChange,
      changeIntervalMs: options.changeInterval,
    },
    stop: async () => {
      clearInterval(changer);
      gateway.onModuleDestroy();
      hub.onModuleDestroy();
      await collector.onModuleDestroy();
      await store.clear(datasourceId);
      await redis.run('bench cleanup', (client) =>
        client.del(redis.key('tv:active')),
      );
      await redis.onModuleDestroy();
      await opcUa.onModuleDestroy();
      await new Promise((resolve) => http.close(resolve));
      await server.shutdown(0);
    },
  };
}

// ---------------------------------------------------------------- e2e

async function e2eTarget(): Promise<Target> {
  const username = process.env.BENCH_USERNAME;
  const password = process.env.BENCH_PASSWORD;
  if (!username || !password)
    throw new Error(
      'e2e mode needs BENCH_USERNAME and BENCH_PASSWORD in the environment',
    );
  if (!options.project) throw new Error('e2e mode needs --project=<uuid>');
  const api = async <T>(
    method: string,
    path: string,
    body?: unknown,
    token?: string,
  ) => {
    const response = await fetch(`${options.baseUrl}/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Origin: options.origin,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok)
      throw new Error(
        `${method} ${path} -> ${response.status} ${text.slice(0, 200)}`,
      );
    return { data: JSON.parse(text) as T, bytes: text.length };
  };

  const login = await api<{ accessToken: string }>('POST', '/auth/login', {
    username,
    password,
  });
  const token = login.data.accessToken;
  const project = await api<{ status: string; name: string }>(
    'GET',
    `/projects/${options.project}`,
    undefined,
    token,
  );
  const tags = await api<Array<{ id: string }>>(
    'GET',
    `/projects/${options.project}/tags`,
    undefined,
    token,
  );
  const tagIds = tags.data.slice(0, options.tags).map((tag) => tag.id);
  if (!tagIds.length) throw new Error('The project has no tags');
  const consumer =
    options.consumer === 'auto'
      ? project.data.status === 'RUNNING'
        ? 'runtime'
        : 'designer'
      : options.consumer;
  const wsUrl = new URL(`${options.baseUrl}${TAG_VALUES_WS_PATH}`);
  wsUrl.protocol = wsUrl.protocol === 'https:' ? 'wss:' : 'ws:';

  return {
    wsUrl: wsUrl.toString(),
    origin: options.origin,
    token,
    subscribe: { projectId: options.project, tagIds, mode: 'live', consumer },
    latencyOf: (reading, now) => {
      const at = Date.parse(reading.timestamp);
      return Number.isFinite(at) ? now - at : undefined;
    },
    httpRead: async () => {
      const started = performance.now();
      const { bytes } = await api(
        'POST',
        `/projects/${options.project}/tag-values`,
        { tagIds, mode: 'live', consumer },
        token,
      );
      return { bytes, ms: performance.now() - started };
    },
    sampler: new ProcessSampler(options.serverPid),
    describe: {
      baseUrl: options.baseUrl,
      project: `${project.data.name} (${project.data.status})`,
      consumer,
      tagsInProject: tags.data.length,
      serverPid: options.serverPid ?? 'not sampled (use --server-pid)',
    },
    stop: () => Promise.resolve(),
  };
}

// ---------------------------------------------------------------- run

async function main(): Promise<void> {
  console.log(`Tag value performance test (${options.mode})`);
  const target =
    options.mode === 'e2e' ? await e2eTarget() : await pipelineTarget();
  const tagCount = (target.subscribe.tagIds as string[]).length;
  console.log(
    `  ${tagCount} tags x ${options.clients} clients, warm-up ${options.warmup} s, measure ${options.duration} s`,
  );
  for (const [key, value] of Object.entries(target.describe))
    console.log(`  ${key}: ${String(value)}`);

  const latency = new Histogram();
  const clients = Array.from(
    { length: options.clients },
    () =>
      new BenchClient(target.wsUrl, target.origin, latency, target.latencyOf),
  );
  const connectStarted = performance.now();
  await Promise.all(
    clients.map((client, index) =>
      client
        .start(target.token, { id: index + 1, ...target.subscribe })
        .catch((error: Error) => client.stats.errors.push(error.message)),
    ),
  );
  const allSnapshotsMs = performance.now() - connectStarted;

  await sleep(options.warmup * 1000);
  const loop = monitorEventLoopDelay({ resolution: 10 });
  loop.enable();
  target.sampler.start();
  for (const client of clients) client.beginMeasuring();
  const measureStarted = performance.now();
  await sleep(options.duration * 1000);
  for (const client of clients) client.endMeasuring();
  const seconds = (performance.now() - measureStarted) / 1000;
  const process_ = target.sampler.stop();
  loop.disable();

  const http: { bytes: number; ms: number }[] = [];
  if (options.compareHttp && target.httpRead) {
    for (let n = 0; n < 3; n += 1) http.push(await target.httpRead());
  }

  for (const client of clients) client.close();
  await sleep(200);
  await target.stop();

  const stats = clients.map((client) => client.stats);
  const ok = stats.filter(
    (s) => s.snapshotMs !== undefined && !s.errors.length,
  );
  const sum = (pick: (s: ClientStats) => number) =>
    stats.reduce((total, s) => total + pick(s), 0);
  const snapshotTimes = ok.map((s) => s.snapshotMs!).sort((a, b) => a - b);
  const result = {
    mode: options.mode,
    tags: tagCount,
    clients: options.clients,
    measuredSeconds: round(seconds),
    target: target.describe,
    snapshot: {
      allClientsMs: Math.round(allSnapshotsMs),
      perClientMsP50: Math.round(
        snapshotTimes[Math.floor(snapshotTimes.length / 2)] ?? 0,
      ),
      perClientMsMax: Math.round(snapshotTimes.at(-1) ?? 0),
      tagsWithValue: Math.max(0, ...stats.map((s) => s.snapshotTags)),
      kB: kB(Math.max(0, ...stats.map((s) => s.snapshotBytes))),
    },
    perClient: {
      deltasPerSecond: round(sum((s) => s.deltas) / options.clients / seconds),
      valuesPerSecond: Math.round(
        sum((s) => s.values) / options.clients / seconds,
      ),
      kBPerSecondJson: kB(
        sum((s) => s.messageBytes) / options.clients / seconds,
      ),
      kBPerSecondWire: kB(sum((s) => s.wireBytes) / options.clients / seconds),
    },
    latencyMs: latency.summary(),
    process: {
      ...process_,
      scope:
        options.mode === 'e2e'
          ? `pid ${options.serverPid ?? '-'}`
          : 'this process (server + clients)',
      eventLoopDelayMsP99: round(loop.percentile(99) / 1e6),
      eventLoopDelayMsMax: round(loop.max / 1e6),
    },
    http: http.length
      ? {
          responseKB: kB(http[0].bytes),
          msAvg: Math.round(http.reduce((a, b) => a + b.ms, 0) / http.length),
          pollingKBPerSecondPerClient: kB(http[0].bytes / 2),
        }
      : undefined,
    failedClients: stats.length - ok.length,
    errors: [...new Set(stats.flatMap((s) => s.errors))].slice(0, 10),
  };

  printReport(result);
  if (options.json)
    writeFileSync(options.json, JSON.stringify(result, null, 2));

  const failures: string[] = [];
  if (result.failedClients)
    failures.push(`${result.failedClients} client(s) failed`);
  if (!result.latencyMs.samples)
    failures.push('no value changes were received');
  if (options.maxP95 !== undefined && result.latencyMs.p95 > options.maxP95)
    failures.push(
      `p95 latency ${result.latencyMs.p95} ms > ${options.maxP95} ms`,
    );
  if (failures.length) {
    console.log(`\nFAIL: ${failures.join('; ')}`);
    process.exit(1);
  }
  console.log('\nPASS');
  process.exit(0);
}

function printReport(result: {
  snapshot: Record<string, number>;
  perClient: Record<string, number>;
  latencyMs: Record<string, number>;
  process: Record<string, number | string>;
  http?: Record<string, number>;
  failedClients: number;
  errors: string[];
}): void {
  const section = (title: string, rows: Record<string, unknown>) => {
    console.log(`\n${title}`);
    for (const [key, value] of Object.entries(rows))
      console.log(`  ${key.padEnd(28)} ${String(value)}`);
  };
  section(
    'Snapshot (connect -> auth -> subscribe -> first values)',
    result.snapshot,
  );
  section('Changes per client', result.perClient);
  section(
    'Latency: value changed at source -> received (ms)',
    result.latencyMs,
  );
  section('Process', result.process);
  if (result.http)
    section('HTTP POST /tag-values (same tags, for comparison)', result.http);
  if (result.errors.length)
    section(
      'Errors',
      Object.fromEntries(result.errors.map((e, i) => [i + 1, e])),
    );
}

main().catch((error: Error) => {
  console.error(`Benchmark failed: ${error.message}`);
  process.exit(1);
});
