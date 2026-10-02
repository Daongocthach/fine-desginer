import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import { Role } from '../../common/enums/role.enum';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { JwtStrategy } from '../auth/jwt.strategy';
import { RuntimeAccessService } from '../runtime/runtime-access.service';
import { RuntimeAuthService } from '../runtime/runtime-auth.service';
import type { RuntimeJwtPayload } from '../runtime/runtime-viewer.interface';
import { RuntimeViewerService } from '../runtime/runtime-viewer.service';
import { SubscribeTagValuesDto } from './dto/read-tag-values.dto';
import {
  PushClient,
  TagPushMessage,
  TagValuesHub,
} from './tag-values-hub.service';
import {
  TAG_VALUES_WS_PATH,
  TAG_WS_AUTH_TIMEOUT_MS,
  TAG_WS_MAX_PAYLOAD_BYTES,
  TAG_WS_MAX_SUBSCRIPTIONS,
  TAG_WS_REVALIDATE_MS,
} from './tag-values.constants';

/** Close codes (4000-4999 are application defined). */
export const WS_CLOSE_UNAUTHORIZED = 4401;

const HEARTBEAT_MS = 30_000;

interface JwtPayload {
  sub: string;
  username: string;
  role: string;
  sid: string;
  exp?: number;
}

/** Client -> server messages. */
type ClientMessage =
  | { type: 'auth'; token: string }
  | ({ type: 'subscribe' } & Record<string, unknown>)
  | { type: 'unsubscribe'; id: number };

class Connection implements PushClient {
  user?: AuthUser;
  payload?: JwtPayload;
  /** Set when the connection signed in with a runtime (project) account. */
  runtime?: RuntimeJwtPayload;
  alive = true;
  /** Messages are handled one after another. */
  queue: Promise<void> = Promise.resolve();
  authTimer?: NodeJS.Timeout;
  expiryTimer?: NodeJS.Timeout;
  revalidateTimer?: NodeJS.Timeout;

  constructor(readonly socket: WebSocket) {}

  get bufferedAmount(): number {
    return this.socket.bufferedAmount;
  }

  send(message: TagPushMessage): void {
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
 * WebSocket endpoint for live tag values: `GET /api/tag-values/ws`.
 *
 * Protocol (JSON text frames):
 * 1. Client sends `{type:'auth', token}` with its access token within 5 s
 *    (never in the URL, which ends up in logs). It may send a new token at any
 *    time; the connection is closed with 4401 when the token expires or the
 *    session is revoked, and the client reconnects after refreshing.
 * 2. Client sends `{type:'subscribe', id, projectId, tagIds, mode?, consumer?}`
 *    (same fields and limits as POST /projects/:id/tag-values). The server
 *    answers `snapshot`, then `delta`s with changed values only.
 * 3. `{type:'unsubscribe', id}` ends a subscription.
 *
 * Access: a valid, unrevoked session and VIEW access to the project, checked
 * on subscribe and every minute. A runtime account token only subscribes to
 * its own project, as consumer `runtime`, and only to the tags of the widgets
 * its role sees.
 */
@Injectable()
export class TagValuesGateway
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(TagValuesGateway.name);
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
    private readonly prisma: PrismaService,
    private readonly hub: TagValuesHub,
    @Optional() private readonly runtimeAuth?: RuntimeAuthService,
    @Optional() private readonly runtimeViewers?: RuntimeViewerService,
    @Optional() private readonly runtimeAccess?: RuntimeAccessService,
  ) {}

  onApplicationBootstrap(): void {
    const httpServer = this.adapterHost.httpAdapter?.getHttpServer() as
      import('node:http').Server | undefined;
    if (!httpServer) return;
    this.server = new WebSocketServer({
      noServer: true,
      maxPayload: TAG_WS_MAX_PAYLOAD_BYTES,
      // A 10k-tag snapshot is ~1.5 MB of JSON (100k: ~16 MB) and compresses well.
      perMessageDeflate: {
        threshold: 4096,
        zlibDeflateOptions: { level: 1 },
        serverNoContextTakeover: true,
        clientNoContextTakeover: true,
      },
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
    if (path !== TAG_VALUES_WS_PATH || !this.server) return;
    if (!this.originAllowed(request)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    this.server.handleUpgrade(request, socket, head, (ws) =>
      this.server!.emit('connection', ws, request),
    );
  }

  /**
   * Browsers always send Origin on WebSocket requests and CORS does not apply,
   * so only configured origins (or the same host) may connect. Clients
   * without Origin are not browsers and still need a valid token.
   */
  private originAllowed(request: IncomingMessage): boolean {
    const origin = request.headers.origin;
    if (!origin) return true;
    const allowed = this.config
      .get<string>('CORS_ORIGINS', 'http://localhost:5173')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (allowed.includes('*') || allowed.includes(origin)) return true;
    try {
      return new URL(origin).host === request.headers.host;
    } catch {
      return false;
    }
  }

  private connected(socket: WebSocket): void {
    const connection = new Connection(socket);
    this.connections.add(connection);
    connection.authTimer = setTimeout(
      () => socket.close(WS_CLOSE_UNAUTHORIZED, 'Authentication required'),
      TAG_WS_AUTH_TIMEOUT_MS,
    );
    socket.on('pong', () => (connection.alive = true));
    socket.on('message', (data: RawData, isBinary: boolean) => {
      // In order: `subscribe` sent right after `auth` waits for the token check.
      connection.queue = connection.queue
        .then(() => this.message(connection, data, isBinary))
        .catch((error: Error) => {
          this.logger.warn(`Tag value message failed: ${error.message}`);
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
      this.hub.disconnect(connection);
    });
    socket.on('error', () => socket.terminate());
  }

  private async message(
    connection: Connection,
    data: RawData,
    isBinary: boolean,
  ): Promise<void> {
    let message: ClientMessage;
    try {
      if (isBinary) throw new Error('binary');
      message = JSON.parse(rawText(data)) as ClientMessage;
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
      connection.socket.close(WS_CLOSE_UNAUTHORIZED, 'Authentication required');
      return;
    }
    if (message.type === 'unsubscribe') {
      if (typeof message.id === 'number')
        this.hub.unsubscribe(connection, message.id);
      return;
    }
    if (message.type === 'subscribe') {
      await this.subscribe(connection, message);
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
      (connection.user &&
        (connection.user.id !== verified.user.id ||
          Boolean(connection.runtime) !== Boolean(verified.runtime)))
    ) {
      connection.socket.close(
        WS_CLOSE_UNAUTHORIZED,
        'Invalid or expired token',
      );
      return;
    }
    const first = !connection.user;
    connection.user = verified.user;
    connection.payload = verified.payload;
    connection.runtime = verified.runtime;
    clearTimeout(connection.authTimer);
    clearTimeout(connection.expiryTimer);
    if (verified.payload.exp) {
      const remaining = verified.payload.exp * 1000 - Date.now();
      connection.expiryTimer = setTimeout(
        () => connection.socket.close(WS_CLOSE_UNAUTHORIZED, 'Token expired'),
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

  private async verify(
    token: string,
  ): Promise<
    | { user: AuthUser; payload: JwtPayload; runtime?: RuntimeJwtPayload }
    | undefined
  > {
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(token, {
        secret: this.config.getOrThrow<string>('JWT_SECRET'),
        issuer: 'fine-designer-server',
        audience: 'fine-designer-api',
      });
      const user = (await this.jwtStrategy.validate(payload)) as AuthUser;
      return { user, payload };
    } catch {
      return this.verifyRuntime(token);
    }
  }

  /** Runtime account token (see RuntimeAuthService). */
  private async verifyRuntime(
    token: string,
  ): Promise<
    | { user: AuthUser; payload: JwtPayload; runtime: RuntimeJwtPayload }
    | undefined
  > {
    if (!this.runtimeAuth) return undefined;
    const runtime = await this.runtimeAuth.verifyAccessToken(token);
    if (!runtime) return undefined;
    const account = await this.runtimeAuth.sessionUser(runtime);
    if (!account) return undefined;
    return {
      user: runtimeAuthUser(account.id, account.username, runtime.sid),
      payload: {
        sub: runtime.sub,
        username: account.username,
        role: RUNTIME_ROLE,
        sid: runtime.sid,
        exp: runtime.exp,
      },
      runtime,
    };
  }

  /**
   * Runtime connections: own project only, consumer `runtime`, and only the
   * tags of the widgets the account's role sees. Returns false when refused.
   */
  private async restrictRuntime(
    connection: Connection,
    dto: SubscribeTagValuesDto,
  ): Promise<boolean> {
    if (!connection.runtime) return true;
    const viewer = await this.runtimeViewers?.fromRuntimePayload(
      dto.projectId,
      undefined,
      connection.runtime,
    );
    if (!viewer || !this.runtimeAccess) return false;
    const allowed = await this.runtimeAccess.tagAccess(viewer);
    if (allowed)
      dto.tagIds = dto.tagIds.filter((id) => allowed.readableTagIds.has(id));
    dto.consumer = 'runtime';
    dto.mode = 'live';
    return true;
  }

  private async subscribe(
    connection: Connection,
    message: Record<string, unknown>,
  ): Promise<void> {
    const { type: _type, ...body } = message;
    const dto = plainToInstance(SubscribeTagValuesDto, body);
    const problems = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    const id = typeof body.id === 'number' ? body.id : undefined;
    if (problems.length) {
      connection.send({
        type: 'error',
        id,
        code: 'BAD_REQUEST',
        message: problems
          .flatMap((problem) => Object.values(problem.constraints ?? {}))
          .slice(0, 3)
          .join('; '),
      });
      return;
    }
    if (
      !this.hub.hasSubscription(connection, dto.id) &&
      this.hub.subscriptionCount(connection) >= TAG_WS_MAX_SUBSCRIPTIONS
    ) {
      connection.send({
        type: 'error',
        id: dto.id,
        code: 'TOO_MANY_SUBSCRIPTIONS',
        message: `At most ${TAG_WS_MAX_SUBSCRIPTIONS} subscriptions per connection`,
      });
      return;
    }
    if (
      connection.runtime
        ? !(await this.restrictRuntime(connection, dto))
        : !(await this.canView(connection.user!, dto.projectId))
    ) {
      connection.send({
        type: 'error',
        id: dto.id,
        code: 'FORBIDDEN',
        message: 'Insufficient project permission',
      });
      return;
    }
    // Registered at once; the snapshot follows without holding up later
    // messages (unsubscribe, a new token) of this connection.
    void this.hub.subscribe(connection, dto);
  }

  /** Same rule as ProjectAccess(VIEW): admins, or any project membership. */
  private async canView(user: AuthUser, projectId: string): Promise<boolean> {
    if (user.role === Role.ADMIN) return true;
    const membership = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: user.id } },
      select: { permission: true },
    });
    return Boolean(membership);
  }

  /** Revoked sessions and removed memberships end the connection's access. */
  private async revalidate(connection: Connection): Promise<void> {
    if (!connection.payload) return;
    if (connection.runtime) {
      await this.revalidateRuntime(connection, connection.runtime);
      return;
    }
    try {
      connection.user = (await this.jwtStrategy.validate(
        connection.payload,
      )) as AuthUser;
    } catch {
      connection.socket.close(
        WS_CLOSE_UNAUTHORIZED,
        'Session expired or revoked',
      );
      return;
    }
    for (const projectId of this.hub.projectIds(connection)) {
      if (!(await this.canView(connection.user, projectId)))
        this.hub.revoke(
          connection,
          projectId,
          'Insufficient project permission',
        );
    }
  }

  /** Disabled accounts, revoked sessions or a mode change end runtime access. */
  private async revalidateRuntime(
    connection: Connection,
    runtime: RuntimeJwtPayload,
  ): Promise<void> {
    const viewer = await this.runtimeViewers
      ?.fromRuntimePayload(runtime.pid, undefined, runtime)
      .catch(() => undefined);
    if (!viewer) {
      connection.socket.close(
        WS_CLOSE_UNAUTHORIZED,
        'Session expired or revoked',
      );
      return;
    }
    for (const projectId of this.hub.projectIds(connection))
      if (projectId !== runtime.pid)
        this.hub.revoke(
          connection,
          projectId,
          'Insufficient project permission',
        );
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

/** Pseudo role of runtime connections; never matches a designer role. */
const RUNTIME_ROLE = 'RUNTIME_ACCOUNT';

function runtimeAuthUser(
  id: string,
  username: string,
  sessionId: string,
): AuthUser {
  return { id, username, role: RUNTIME_ROLE, permissions: [], sessionId };
}

function rawText(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8');
  return data.toString('utf8');
}
