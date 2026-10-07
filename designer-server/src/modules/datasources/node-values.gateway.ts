import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import {
  HttpException,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import { Role } from '../../common/enums/role.enum';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { isWebSocketOriginAllowed } from '../../common/utils/ws-origin';
import { PrismaService } from '../../database/prisma.service';
import { JwtStrategy } from '../auth/jwt.strategy';
import { DatasourcesService } from './datasources.service';
import { WatchNodeValuesDto } from './dto/watch-node-values.dto';
import {
  OpcUaClientService,
  type OpcUaConnectionConfig,
  type OpcUaReadResult,
} from './opc-ua-client.service';
import type { OpcUaSubscription } from './opc-ua-subscription';
import {
  TAG_WS_AUTH_TIMEOUT_MS,
  TAG_WS_REVALIDATE_MS,
} from './tag-values.constants';

/** WebSocket path (below the global /api prefix); separate from the tag value socket. */
export const NODE_VALUES_WS_PATH = '/api/datasource-nodes/ws';
/** Close code for a missing, invalid or expired token (same as the tag socket). */
export const NODE_WS_CLOSE_UNAUTHORIZED = 4401;
/** Close code when the user may not browse connections. */
export const NODE_WS_CLOSE_FORBIDDEN = 4403;
/** Permission needed, as for GET /projects/:projectId/datasources/:id/browse. */
const REQUIRED_PERMISSION = 'designer.access';
/** Changes are batched into one message this often. */
const FLUSH_MS = 100;
/** Without OPC UA subscriptions, watched nodes are read this often. */
const POLL_MS = 1_000;
const HEARTBEAT_MS = 30_000;
/** Watch messages are small (500 NodeIds); reject anything larger. */
const MAX_PAYLOAD_BYTES = 256 * 1024;

interface JwtPayload {
  sub: string;
  username: string;
  role: string;
  sid: string;
  exp?: number;
}

export type NodeValuesServerMessage =
  | { type: 'ready' }
  | { type: 'values'; id: number; values: OpcUaReadResult[] }
  | { type: 'error'; id?: number; code: string; message: string };

/** The nodes one connection watches on one datasource. */
class Watch {
  nodeIds = new Set<string>();
  subscription?: OpcUaSubscription;
  pollTimer?: NodeJS.Timeout;
  /** Last value sent per node while polling, to send changes only. */
  lastSent = new Map<string, string>();
  pending = new Map<string, OpcUaReadResult>();
  flushTimer?: NodeJS.Timeout;
  closed = false;

  constructor(
    readonly projectId: string,
    readonly datasourceId: string,
    readonly config: OpcUaConnectionConfig,
    public id: number,
  ) {}
}

class Connection {
  user?: AuthUser;
  payload?: JwtPayload;
  alive = true;
  watch?: Watch;
  queue: Promise<void> = Promise.resolve();
  authTimer?: NodeJS.Timeout;
  expiryTimer?: NodeJS.Timeout;
  revalidateTimer?: NodeJS.Timeout;

  constructor(readonly socket: WebSocket) {}

  send(message: NodeValuesServerMessage): void {
    if (this.socket.readyState === WebSocket.OPEN)
      this.socket.send(JSON.stringify(message));
  }

  clearTimers(): void {
    clearTimeout(this.authTimer);
    clearTimeout(this.expiryTimer);
    clearInterval(this.revalidateTimer);
  }
}

/**
 * Live values of raw OPC UA nodes for the connection browser:
 * `GET /api/datasource-nodes/ws`. Separate from the tag value socket, since
 * these nodes are not project tags.
 *
 * Protocol (JSON text frames):
 * 1. `{type:'auth', token}` within 5 s (designer access token, never in the
 *    URL). The server answers `ready`; it may be sent again with a new token.
 * 2. `{type:'watch', id, projectId, datasourceId, nodeIds}` (≤ 500) replaces the watched
 *    nodes. The server pushes `{type:'values', id, values}` with the current
 *    value of newly watched nodes, then changes only (OPC UA subscription;
 *    polled every second when the server does not support subscriptions).
 * 3. `{type:'unwatch'}` stops watching.
 *
 * Access: a valid, unrevoked designer session with `designer.access` (as
 * browse) and membership of the connection's project, re-checked every
 * minute. Runtime account tokens are refused.
 */
@Injectable()
export class NodeValuesGateway
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(NodeValuesGateway.name);
  private server?: WebSocketServer;
  private heartbeat?: NodeJS.Timeout;
  private readonly connections = new Set<Connection>();
  private readonly onUpgrade = (
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ) => this.upgrade(request, socket, head);

  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
    private readonly jwtStrategy: JwtStrategy,
    private readonly datasources: DatasourcesService,
    private readonly opcUa: OpcUaClientService,
    private readonly prisma: PrismaService,
  ) {}

  onApplicationBootstrap(): void {
    const httpServer = this.adapterHost.httpAdapter?.getHttpServer() as
      import('node:http').Server | undefined;
    if (!httpServer) return;
    this.server = new WebSocketServer({
      noServer: true,
      maxPayload: MAX_PAYLOAD_BYTES,
    });
    this.server.on('connection', (socket: WebSocket) => this.connected(socket));
    httpServer.on('upgrade', this.onUpgrade);
    this.heartbeat = setInterval(() => this.ping(), HEARTBEAT_MS);
    this.heartbeat.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.heartbeat);
    const httpServer = this.adapterHost.httpAdapter?.getHttpServer() as
      import('node:http').Server | undefined;
    httpServer?.off('upgrade', this.onUpgrade);
    for (const connection of this.connections) {
      connection.clearTimers();
      void this.stopWatch(connection);
      connection.socket.close(1001, 'Server shutting down');
    }
    this.server?.close();
  }

  private upgrade(
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): void {
    const path = (request.url ?? '').split('?')[0];
    if (path !== NODE_VALUES_WS_PATH || !this.server) return;
    if (!isWebSocketOriginAllowed(request, this.config)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    this.server.handleUpgrade(request, socket, head, (ws) =>
      this.server!.emit('connection', ws, request),
    );
  }

  private connected(socket: WebSocket): void {
    const connection = new Connection(socket);
    this.connections.add(connection);
    connection.authTimer = setTimeout(
      () => socket.close(NODE_WS_CLOSE_UNAUTHORIZED, 'Authentication required'),
      TAG_WS_AUTH_TIMEOUT_MS,
    );
    socket.on('pong', () => (connection.alive = true));
    socket.on('message', (data: RawData, isBinary: boolean) => {
      // One after another: a watch sent right after auth waits for the token check.
      connection.queue = connection.queue
        .then(() => this.message(connection, data, isBinary))
        .catch((error: Error) => {
          this.logger.warn(`Node value message failed: ${error.message}`);
          connection.send({
            type: 'error',
            code: 'INTERNAL',
            message: 'Request failed',
          });
        });
    });
    socket.on('close', () => {
      connection.clearTimers();
      this.connections.delete(connection);
      void this.stopWatch(connection);
    });
    socket.on('error', () => socket.terminate());
  }

  private async message(
    connection: Connection,
    data: RawData,
    isBinary: boolean,
  ): Promise<void> {
    let message: Record<string, unknown>;
    try {
      if (isBinary) throw new Error('binary');
      message = JSON.parse(rawText(data)) as Record<string, unknown>;
      if (!message || typeof message !== 'object') throw new Error('shape');
    } catch {
      connection.send({
        type: 'error',
        code: 'BAD_REQUEST',
        message: 'Invalid message',
      });
      return;
    }

    if (message.type === 'auth') {
      await this.authenticate(connection, message.token);
      return;
    }
    if (!connection.user) {
      connection.socket.close(
        NODE_WS_CLOSE_UNAUTHORIZED,
        'Authentication required',
      );
      return;
    }
    if (message.type === 'unwatch') {
      await this.stopWatch(connection);
      return;
    }
    if (message.type === 'watch') {
      const { type: _type, ...body } = message;
      await this.watch(connection, body);
      return;
    }
    connection.send({
      type: 'error',
      code: 'BAD_REQUEST',
      message: 'Unknown message type',
    });
  }

  private async authenticate(
    connection: Connection,
    token: unknown,
  ): Promise<void> {
    const verified =
      typeof token === 'string' ? await this.verify(token) : undefined;
    if (
      !verified ||
      (connection.user && connection.user.id !== verified.user.id)
    ) {
      connection.socket.close(
        NODE_WS_CLOSE_UNAUTHORIZED,
        'Invalid or expired token',
      );
      return;
    }
    if (!canBrowse(verified.user)) {
      connection.socket.close(
        NODE_WS_CLOSE_FORBIDDEN,
        'Insufficient permission',
      );
      return;
    }
    const first = !connection.user;
    connection.user = verified.user;
    connection.payload = verified.payload;
    clearTimeout(connection.authTimer);
    clearTimeout(connection.expiryTimer);
    if (verified.payload.exp) {
      const remaining = verified.payload.exp * 1000 - Date.now();
      connection.expiryTimer = setTimeout(
        () =>
          connection.socket.close(NODE_WS_CLOSE_UNAUTHORIZED, 'Token expired'),
        Math.max(0, Math.min(remaining, 2 ** 31 - 1)),
      );
    }
    if (first) {
      connection.revalidateTimer = setInterval(
        () => void this.revalidate(connection),
        TAG_WS_REVALIDATE_MS,
      );
      connection.send({ type: 'ready' });
    }
  }

  /** Designer access tokens only; runtime account tokens fail verification here. */
  private async verify(
    token: string,
  ): Promise<{ user: AuthUser; payload: JwtPayload } | undefined> {
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(token, {
        secret: this.config.getOrThrow<string>('JWT_SECRET'),
        issuer: 'fine-designer-server',
        audience: 'fine-designer-api',
      });
      const user = (await this.jwtStrategy.validate(payload)) as AuthUser;
      return { user, payload };
    } catch {
      return undefined;
    }
  }

  /** Revoked sessions and removed permissions end the connection. */
  private async revalidate(connection: Connection): Promise<void> {
    if (!connection.payload) return;
    try {
      connection.user = (await this.jwtStrategy.validate(
        connection.payload,
      )) as AuthUser;
    } catch {
      connection.socket.close(
        NODE_WS_CLOSE_UNAUTHORIZED,
        'Session expired or revoked',
      );
      return;
    }
    if (!canBrowse(connection.user)) {
      connection.socket.close(
        NODE_WS_CLOSE_FORBIDDEN,
        'Insufficient permission',
      );
      return;
    }
    const watch = connection.watch;
    if (watch && !(await this.canView(connection.user, watch.projectId))) {
      await this.stopWatch(connection);
      connection.send({
        type: 'error',
        id: watch.id,
        code: 'FORBIDDEN',
        message: 'Insufficient project permission',
      });
    }
  }
  /** System ADMIN or any membership of the project (as the tag value socket). */
  private async canView(user: AuthUser, projectId: string): Promise<boolean> {
    if (user.role === Role.ADMIN) return true;
    const membership = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: user.id } },
      select: { permission: true },
    });
    return Boolean(membership);
  }

  private async watch(
    connection: Connection,
    body: Record<string, unknown>,
  ): Promise<void> {
    const dto = plainToInstance(WatchNodeValuesDto, body);
    const problems = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (problems.length) {
      connection.send({
        type: 'error',
        id: typeof body.id === 'number' ? body.id : undefined,
        code: 'BAD_REQUEST',
        message: problems
          .flatMap((problem) => Object.values(problem.constraints ?? {}))
          .slice(0, 3)
          .join('; '),
      });
      return;
    }

    if (!(await this.canView(connection.user!, dto.projectId))) {
      await this.stopWatch(connection);
      connection.send({
        type: 'error',
        id: dto.id,
        code: 'FORBIDDEN',
        message: 'Insufficient project permission',
      });
      return;
    }
    let watch = connection.watch;
    if (
      watch &&
      (watch.projectId !== dto.projectId ||
        watch.datasourceId !== dto.datasourceId)
    ) {
      await this.stopWatch(connection);
      watch = undefined;
    }
    if (!watch) {
      let config: OpcUaConnectionConfig;
      try {
        config = await this.datasources.opcUaConfig(
          dto.projectId,
          dto.datasourceId,
        );
      } catch (error) {
        connection.send(errorMessage(dto.id, error));
        return;
      }
      watch = new Watch(dto.projectId, dto.datasourceId, config, dto.id);
      connection.watch = watch;
    }
    watch.id = dto.id;

    const wanted = new Set(dto.nodeIds);
    const added = dto.nodeIds.filter((nodeId) => !watch.nodeIds.has(nodeId));
    watch.nodeIds = wanted;
    for (const nodeId of watch.lastSent.keys())
      if (!wanted.has(nodeId)) watch.lastSent.delete(nodeId);
    for (const nodeId of watch.pending.keys())
      if (!wanted.has(nodeId)) watch.pending.delete(nodeId);

    if (!watch.subscription && !watch.pollTimer)
      await this.startReader(connection, watch);
    if (watch.closed) return;

    if (watch.subscription) {
      // Newly monitored items report their current value as their first change.
      try {
        const refused = await watch.subscription.sync([...wanted]);
        this.queueValues(connection, watch, refused);
      } catch {
        await this.fallBackToPolling(connection, watch);
      }
    } else if (added.length) {
      await this.pollOnce(connection, watch, added);
    }
  }

  /** OPC UA subscription when the server allows it, otherwise polling. */
  private async startReader(
    connection: Connection,
    watch: Watch,
  ): Promise<void> {
    if (this.config.get<boolean>('OPC_UA_SUBSCRIPTIONS_ENABLED', true)) {
      try {
        watch.subscription = await this.opcUa.subscribe(watch.config, {
          onChanges: (readings) => {
            if (connection.watch === watch)
              this.queueValues(connection, watch, readings);
          },
          onClosed: () => {
            if (connection.watch !== watch || watch.closed) return;
            watch.subscription = undefined;
            void this.fallBackToPolling(connection, watch);
          },
        });
        if (watch.closed) await watch.subscription.close();
        return;
      } catch {
        // Fall through to polling.
      }
    }
    this.startPolling(connection, watch);
  }

  private async fallBackToPolling(
    connection: Connection,
    watch: Watch,
  ): Promise<void> {
    const subscription = watch.subscription;
    watch.subscription = undefined;
    await subscription?.close().catch(() => undefined);
    if (watch.closed || watch.pollTimer) return;
    this.startPolling(connection, watch);
    await this.pollOnce(connection, watch, [...watch.nodeIds]);
  }

  private startPolling(connection: Connection, watch: Watch): void {
    watch.pollTimer = setInterval(
      () => void this.pollOnce(connection, watch, [...watch.nodeIds]),
      POLL_MS,
    );
    watch.pollTimer.unref();
  }

  /** Reads `nodeIds` and queues the values that changed since they were last sent. */
  private async pollOnce(
    connection: Connection,
    watch: Watch,
    nodeIds: string[],
  ): Promise<void> {
    if (!nodeIds.length || watch.closed) return;
    let readings: OpcUaReadResult[];
    try {
      readings = await this.opcUa.read(watch.config, nodeIds);
    } catch {
      const timestamp = new Date().toISOString();
      readings = nodeIds.map((nodeId) => ({
        nodeId,
        value: null,
        quality: 'BadCommunicationError',
        timestamp,
      }));
    }
    const changed = readings.filter((reading) => {
      const key = JSON.stringify([reading.value, reading.quality]);
      if (watch.lastSent.get(reading.nodeId) === key) return false;
      watch.lastSent.set(reading.nodeId, key);
      return true;
    });
    this.queueValues(connection, watch, changed);
  }

  /** Batches readings of watched nodes into one `values` message per FLUSH_MS. */
  private queueValues(
    connection: Connection,
    watch: Watch,
    readings: OpcUaReadResult[],
  ): void {
    for (const reading of readings)
      if (watch.nodeIds.has(reading.nodeId))
        watch.pending.set(reading.nodeId, reading);
    if (!watch.pending.size || watch.flushTimer) return;
    watch.flushTimer = setTimeout(() => {
      watch.flushTimer = undefined;
      if (watch.closed || !watch.pending.size) return;
      const values = [...watch.pending.values()];
      watch.pending.clear();
      connection.send({ type: 'values', id: watch.id, values });
    }, FLUSH_MS);
  }

  private async stopWatch(connection: Connection): Promise<void> {
    const watch = connection.watch;
    if (!watch) return;
    connection.watch = undefined;
    watch.closed = true;
    clearInterval(watch.pollTimer);
    clearTimeout(watch.flushTimer);
    const subscription = watch.subscription;
    watch.subscription = undefined;
    await subscription?.close().catch(() => undefined);
  }

  /** Drops connections that stopped answering pings (e.g. a lost network). */
  private ping(): void {
    for (const connection of this.connections) {
      if (!connection.alive) {
        connection.socket.terminate();
        continue;
      }
      connection.alive = false;
      connection.socket.ping();
    }
  }
}

function canBrowse(user: AuthUser): boolean {
  return (
    user.role === Role.ADMIN ||
    (user.permissions ?? []).includes(REQUIRED_PERMISSION)
  );
}

function errorMessage(id: number, error: unknown): NodeValuesServerMessage {
  if (error instanceof HttpException) {
    const status = error.getStatus();
    return {
      type: 'error',
      id,
      code:
        status === 404
          ? 'NOT_FOUND'
          : status === 400
            ? 'BAD_REQUEST'
            : 'UNAVAILABLE',
      message: error.message,
    };
  }
  return { type: 'error', id, code: 'INTERNAL', message: 'Request failed' };
}

function rawText(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8');
  return data.toString('utf8');
}
