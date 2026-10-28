import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { randomUUID } from 'node:crypto';
import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { Role } from '../../common/enums/role.enum';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { isWebSocketOriginAllowed } from '../../common/utils/ws-origin';
import {
  ProjectChangeEvents,
  type ProjectChangeEvent,
  type ProjectChangeScope,
} from '../../common/realtime/project-changes';
import { PrismaService } from '../../database/prisma.service';
import { JwtStrategy } from '../auth/jwt.strategy';
import {
  ScreenDesignEvents,
  type ScreenDesignSavedEvent,
} from './screen-design-events.service';

/** WebSocket path (below the global /api prefix). */
export const SCREEN_COLLAB_WS_PATH = '/api/screens/collaboration/ws';
/** Close code for a missing, invalid or expired token (as the tag sockets). */
export const COLLAB_WS_CLOSE_UNAUTHORIZED = 4401;

const AUTH_TIMEOUT_MS = 5_000;
const REVALIDATE_MS = 60_000;
const HEARTBEAT_MS = 30_000;
/** A paste of many widgets fits; anything larger is refused by `ws`. */
const MAX_PAYLOAD_BYTES = 4 * 1024 * 1024;
/** Messages are skipped for a client that has this much queued. */
const MAX_BUFFERED_BYTES = 8 * 1024 * 1024;
const MAX_SELECTION_IDS = 2_000;
const MAX_CHANGE_ITEMS = 5_000;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LOCALE_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const PERMISSION_RANK = { VIEW: 1, EDIT: 2, ADMIN: 3 } as const;

interface JwtPayload {
  sub: string;
  username: string;
  role: string;
  sid: string;
  exp?: number;
}

/** Someone with the screen open in the designer (one per browser tab). */
export interface CollaborationPeer {
  peerId: string;
  userId: string;
  username: string;
  displayName: string | null;
  role?: string;
  /** Locale whose texts the peer's document holds; changes only apply between equal locales. */
  locale: string | null;
  canEdit: boolean;
}

export type CollaborationServerMessage =
  | { type: 'ready' }
  | {
      type: 'joined';
      screenId: string;
      peerId: string;
      canEdit: boolean;
      peers: CollaborationPeer[];
    }
  | { type: 'peer-joined'; peer: CollaborationPeer }
  | { type: 'peer-updated'; peer: CollaborationPeer }
  | { type: 'peer-left'; peerId: string }
  | { type: 'cursor'; peerId: string; x: number | null; y: number | null }
  | { type: 'selection'; peerId: string; ids: string[] }
  | ({ type: 'changes'; peerId: string } & RelayedChanges)
  | { type: 'ack'; clientSeq: number }
  | {
      type: 'saved';
      designVersion: number;
      locale: string;
      clientId: string | null;
    }
  | {
      type: 'project-changed';
      scope: ProjectChangeScope;
      screenId: string | null;
    }
  | { type: 'error'; code: string; message: string };

interface RelayedChanges {
  locale: string | null;
  add?: unknown[];
  patches?: unknown[];
  remove?: string[];
  screen?: Record<string, unknown>;
}

/** One socket of the collaboration gateway. */
export class CollaborationConnection {
  user?: AuthUser;
  payload?: JwtPayload;
  alive = true;
  room?: Room;
  peer?: CollaborationPeer;
  authTimer?: NodeJS.Timeout;
  expiryTimer?: NodeJS.Timeout;
  revalidateTimer?: NodeJS.Timeout;
  queue: Promise<void> = Promise.resolve();

  constructor(readonly socket: WebSocket) {}

  send(message: CollaborationServerMessage): void {
    if (this.socket.readyState !== WebSocket.OPEN) return;
    // Cursor moves of a client that cannot keep up are dropped, never document changes.
    if (
      message.type === 'cursor' &&
      this.socket.bufferedAmount > MAX_BUFFERED_BYTES
    )
      return;
    this.socket.send(JSON.stringify(message));
  }

  clearTimers(): void {
    clearTimeout(this.authTimer);
    clearTimeout(this.expiryTimer);
    clearInterval(this.revalidateTimer);
  }
}

interface Room {
  screenId: string;
  projectId: string;
  connections: Set<CollaborationConnection>;
}

/**
 * Real-time collaboration on one screen in the designer:
 * `GET /api/screens/collaboration/ws`.
 *
 * Protocol (JSON text frames):
 * 1. `{type:'auth', token}` within 5 s (designer access token, never in the
 *    URL); answered with `ready`, may be sent again with a new token.
 * 2. `{type:'join', screenId, locale}` enters the screen's room (leaving the
 *    previous one). The answer `joined` carries this tab's `peerId` and the
 *    other peers; they get `peer-joined`.
 * 3. `cursor {x, y}` (screen pixels, `null` when outside), `selection {ids}`
 *    and `locale {locale}` are relayed to the other peers.
 * 4. `changes {clientSeq, locale, add, patches, remove, screen}` (editors
 *    only) is relayed to the other peers in the order the server received it,
 *    then acknowledged to the sender with `ack {clientSeq}`. A client keeps
 *    its own unacknowledged values when relayed changes touch them, so every
 *    peer ends with the value the server relayed last.
 * 5. `saved {designVersion, locale, clientId}` is pushed after every design
 *    save of the screen (`clientId` is the saving peer, when it sent one).
 * 6. `project-changed {scope, screenId}` is pushed to every room of a project
 *    after a write to its data (screens, tags, symbols, languages, …; see
 *    ProjectChangesInterceptor), so open designers refetch that part.
 *
 * The server only relays document changes; designs are still stored by the
 * editors' saves (PUT /screens/:id/design), which validate them. Rooms live in
 * this process: with several API instances, peers on other instances are not
 * seen (they still get conflicts and reloads through design versions).
 *
 * Access: a valid, unrevoked designer session and membership of the screen's
 * project (system ADMIN: any project), re-checked every minute (a removed
 * member leaves the room with error `ACCESS_REVOKED`). Changes need
 * EDIT permission (OPERATOR accounts are read-only).
 */
@Injectable()
export class ScreenCollaborationGateway
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ScreenCollaborationGateway.name);
  private server?: WebSocketServer;
  private heartbeat?: NodeJS.Timeout;
  private stopSavedListener?: () => void;
  private stopProjectListener?: () => void;
  private readonly connections = new Set<CollaborationConnection>();
  private readonly rooms = new Map<string, Room>();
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
    private readonly events: ScreenDesignEvents,
    private readonly projectChanges: ProjectChangeEvents,
  ) {}

  onApplicationBootstrap(): void {
    this.stopSavedListener = this.events.onSaved((event) => this.saved(event));
    this.stopProjectListener = this.projectChanges.onChange((event) =>
      this.projectChanged(event),
    );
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
    this.stopSavedListener?.();
    this.stopProjectListener?.();
    const httpServer = this.adapterHost.httpAdapter?.getHttpServer() as
      import('node:http').Server | undefined;
    httpServer?.off('upgrade', this.onUpgrade);
    for (const connection of this.connections) {
      connection.clearTimers();
      connection.socket.close(1001, 'Server shutting down');
    }
    this.server?.close();
  }

  /** Peers of a screen (tests, diagnostics). */
  peersOf(screenId: string): CollaborationPeer[] {
    return [...(this.rooms.get(screenId)?.connections ?? [])].flatMap(
      (connection) => (connection.peer ? [connection.peer] : []),
    );
  }

  private upgrade(
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): void {
    const path = (request.url ?? '').split('?')[0];
    if (path !== SCREEN_COLLAB_WS_PATH || !this.server) return;
    if (!isWebSocketOriginAllowed(request, this.config)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    this.server.handleUpgrade(request, socket, head, (ws) =>
      this.server!.emit('connection', ws, request),
    );
  }

  private connected(socket: WebSocket): void {
    const connection = new CollaborationConnection(socket);
    this.connections.add(connection);
    connection.authTimer = setTimeout(
      () =>
        socket.close(COLLAB_WS_CLOSE_UNAUTHORIZED, 'Authentication required'),
      AUTH_TIMEOUT_MS,
    );
    socket.on('pong', () => (connection.alive = true));
    socket.on('message', (data: RawData, isBinary: boolean) => {
      // In order: a join sent right after auth waits for the token check, and
      // changes are relayed in the order they arrived.
      connection.queue = connection.queue
        .then(() => this.message(connection, data, isBinary))
        .catch((error: Error) => {
          this.logger.warn(`Collaboration message failed: ${error.message}`);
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
      this.leave(connection);
    });
    socket.on('error', () => socket.terminate());
  }

  /** Handles one client message; exposed for tests through `handle`. */
  async handle(
    connection: CollaborationConnection,
    message: Record<string, unknown>,
  ) {
    if (message.type === 'auth') {
      await this.authenticate(connection, message.token);
      return;
    }
    if (!connection.user) {
      connection.socket.close(
        COLLAB_WS_CLOSE_UNAUTHORIZED,
        'Authentication required',
      );
      return;
    }
    switch (message.type) {
      case 'join':
        await this.join(connection, message);
        return;
      case 'leave':
        this.leave(connection);
        return;
      case 'cursor':
        this.cursor(connection, message);
        return;
      case 'selection':
        this.selection(connection, message);
        return;
      case 'locale':
        this.locale(connection, message);
        return;
      case 'changes':
        this.changes(connection, message);
        return;
      default:
        connection.send(badRequest('Unknown message type'));
    }
  }

  private async message(
    connection: CollaborationConnection,
    data: RawData,
    isBinary: boolean,
  ): Promise<void> {
    let message: Record<string, unknown>;
    try {
      if (isBinary) throw new Error('binary');
      message = JSON.parse(rawText(data)) as Record<string, unknown>;
      if (!message || typeof message !== 'object' || Array.isArray(message))
        throw new Error('shape');
    } catch {
      connection.send(badRequest('Invalid message'));
      return;
    }
    await this.handle(connection, message);
  }

  private async authenticate(
    connection: CollaborationConnection,
    token: unknown,
  ): Promise<void> {
    const verified =
      typeof token === 'string' ? await this.verify(token) : undefined;
    if (
      !verified ||
      (connection.user && connection.user.id !== verified.user.id)
    ) {
      connection.socket.close(
        COLLAB_WS_CLOSE_UNAUTHORIZED,
        'Invalid or expired token',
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
          connection.socket.close(
            COLLAB_WS_CLOSE_UNAUTHORIZED,
            'Token expired',
          ),
        Math.max(0, Math.min(remaining, 2 ** 31 - 1)),
      );
    }
    if (first) {
      connection.revalidateTimer = setInterval(
        () => void this.revalidate(connection),
        REVALIDATE_MS,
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

  /** Revoked sessions end the connection; lost membership leaves the room. */
  private async revalidate(connection: CollaborationConnection): Promise<void> {
    if (!connection.payload) return;
    try {
      connection.user = (await this.jwtStrategy.validate(
        connection.payload,
      )) as AuthUser;
    } catch {
      connection.socket.close(
        COLLAB_WS_CLOSE_UNAUTHORIZED,
        'Session expired or revoked',
      );
      return;
    }
    const room = connection.room;
    const peer = connection.peer;
    if (!room || !peer) return;
    const access = await this.access(connection.user, room.projectId);
    if (!access) {
      this.leave(connection);
      connection.send({
        type: 'error',
        code: 'ACCESS_REVOKED',
        message: 'Project membership was removed',
      });
      return;
    }
    if (access.canEdit !== peer.canEdit) {
      connection.peer = { ...peer, canEdit: access.canEdit };
      this.broadcast(room, { type: 'peer-updated', peer: connection.peer });
    }
  }

  /** As ProjectAccessGuard: membership (VIEW), EDIT to change; OPERATOR is read-only. */
  private async access(
    user: AuthUser,
    projectId: string,
  ): Promise<{ canEdit: boolean } | null> {
    if (user.role === Role.ADMIN) return { canEdit: true };
    const membership = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: user.id } },
      select: { permission: true },
    });
    if (!membership) return null;
    const permission =
      user.role === Role.OPERATOR
        ? ProjectPermission.VIEW
        : (membership.permission as ProjectPermission);
    return {
      canEdit:
        (PERMISSION_RANK[permission as keyof typeof PERMISSION_RANK] ?? 0) >=
        PERMISSION_RANK.EDIT,
    };
  }

  private async join(
    connection: CollaborationConnection,
    message: Record<string, unknown>,
  ): Promise<void> {
    const screenId = message.screenId;
    const locale = parseLocale(message.locale);
    if (typeof screenId !== 'string' || !UUID_PATTERN.test(screenId)) {
      connection.send(badRequest('screenId must be a UUID'));
      return;
    }
    if (locale === undefined) {
      connection.send(badRequest('Invalid locale'));
      return;
    }
    this.leave(connection);
    const screen = await this.prisma.screen.findUnique({
      where: { id: screenId },
      select: { projectId: true },
    });
    const user = connection.user!;
    const access = screen ? await this.access(user, screen.projectId) : null;
    if (!screen || !access) {
      // Same answer for unknown and foreign screens.
      connection.send({
        type: 'error',
        code: 'FORBIDDEN',
        message: 'Screen not found or not accessible',
      });
      return;
    }
    const profile = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { username: true, displayName: true },
    });
    // The socket may have closed while the checks ran.
    if (!this.connections.has(connection)) return;
    const room = this.rooms.get(screenId) ?? {
      screenId,
      projectId: screen.projectId,
      connections: new Set<CollaborationConnection>(),
    };
    this.rooms.set(screenId, room);
    const peer: CollaborationPeer = {
      peerId: randomUUID(),
      userId: user.id,
      username: profile?.username ?? user.username,
      displayName: profile?.displayName ?? null,
      role: user.role,
      locale,
      canEdit: access.canEdit,
    };
    const others = this.peersOf(screenId);
    room.connections.add(connection);
    connection.room = room;
    connection.peer = peer;
    connection.send({
      type: 'joined',
      screenId,
      peerId: peer.peerId,
      canEdit: peer.canEdit,
      peers: others,
    });
    this.broadcast(room, { type: 'peer-joined', peer }, connection);
  }

  private leave(connection: CollaborationConnection): void {
    const room = connection.room;
    const peer = connection.peer;
    connection.room = undefined;
    connection.peer = undefined;
    if (!room || !peer) return;
    room.connections.delete(connection);
    if (!room.connections.size) this.rooms.delete(room.screenId);
    else this.broadcast(room, { type: 'peer-left', peerId: peer.peerId });
  }

  private cursor(
    connection: CollaborationConnection,
    message: Record<string, unknown>,
  ) {
    const { room, peer } = connection;
    if (!room || !peer) return;
    const x = finiteOrNull(message.x);
    const y = finiteOrNull(message.y);
    this.broadcast(
      room,
      {
        type: 'cursor',
        peerId: peer.peerId,
        x: x === null || y === null ? null : x,
        y: x === null || y === null ? null : y,
      },
      connection,
    );
  }

  private selection(
    connection: CollaborationConnection,
    message: Record<string, unknown>,
  ) {
    const { room, peer } = connection;
    if (!room || !peer) return;
    const ids = message.ids;
    if (
      !Array.isArray(ids) ||
      ids.length > MAX_SELECTION_IDS ||
      !ids.every((id) => typeof id === 'string' && id.length <= 64)
    ) {
      connection.send(badRequest('ids must be a list of widget ids'));
      return;
    }
    this.broadcast(
      room,
      { type: 'selection', peerId: peer.peerId, ids: ids as string[] },
      connection,
    );
  }

  private locale(
    connection: CollaborationConnection,
    message: Record<string, unknown>,
  ) {
    const { room, peer } = connection;
    if (!room || !peer) return;
    const locale = parseLocale(message.locale);
    if (locale === undefined) {
      connection.send(badRequest('Invalid locale'));
      return;
    }
    if (locale === peer.locale) return;
    connection.peer = { ...peer, locale };
    this.broadcast(room, { type: 'peer-updated', peer: connection.peer });
  }

  private changes(
    connection: CollaborationConnection,
    message: Record<string, unknown>,
  ) {
    const { room, peer } = connection;
    if (!room || !peer) {
      connection.send(badRequest('Join a screen first'));
      return;
    }
    const clientSeq = message.clientSeq;
    if (!Number.isSafeInteger(clientSeq)) {
      connection.send(badRequest('clientSeq must be an integer'));
      return;
    }
    if (!peer.canEdit) {
      connection.send({
        type: 'error',
        code: 'FORBIDDEN',
        message: 'Insufficient project permission',
      });
      // Acknowledge anyway so the client stops holding its local values.
      connection.send({ type: 'ack', clientSeq: clientSeq as number });
      return;
    }
    const changes = parseChanges(message);
    if (!changes) {
      connection.send(badRequest('Invalid changes'));
      connection.send({ type: 'ack', clientSeq: clientSeq as number });
      return;
    }
    this.broadcast(
      room,
      { type: 'changes', peerId: peer.peerId, ...changes },
      connection,
    );
    connection.send({ type: 'ack', clientSeq: clientSeq as number });
  }

  private saved(event: ScreenDesignSavedEvent): void {
    const room = this.rooms.get(event.screenId);
    if (!room) return;
    this.broadcast(room, {
      type: 'saved',
      designVersion: event.designVersion,
      locale: event.locale,
      clientId: event.clientId ?? null,
    });
  }

  /** Every open designer of the project (any screen) refetches the changed part. */
  private projectChanged(event: ProjectChangeEvent): void {
    const message: CollaborationServerMessage = {
      type: 'project-changed',
      scope: event.scope,
      screenId: event.screenId ?? null,
    };
    for (const room of this.rooms.values()) {
      if (room.projectId !== event.projectId) continue;
      if (!event.userId) this.broadcast(room, message);
      else
        for (const connection of room.connections)
          if (connection.user?.id === event.userId) connection.send(message);
    }
  }

  private broadcast(
    room: Room,
    message: CollaborationServerMessage,
    except?: CollaborationConnection,
  ): void {
    for (const connection of room.connections)
      if (connection !== except) connection.send(message);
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

function badRequest(message: string): CollaborationServerMessage {
  return { type: 'error', code: 'BAD_REQUEST', message };
}

/** `null` (no locale), a valid locale, or `undefined` when invalid. */
function parseLocale(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.length > 35) return undefined;
  return LOCALE_PATTERN.test(value) ? value : undefined;
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Shape check only: the relayed widgets are applied by other editors and
 * validated in full when one of them saves the design.
 */
function parseChanges(message: Record<string, unknown>): RelayedChanges | null {
  const locale = parseLocale(message.locale);
  if (locale === undefined) return null;
  const changes: RelayedChanges = { locale };
  const { add, patches, remove, screen } = message;
  if (add !== undefined) {
    if (
      !Array.isArray(add) ||
      add.length > MAX_CHANGE_ITEMS ||
      !add.every((item) => isRecord(item) && typeof item.id === 'string')
    )
      return null;
    changes.add = add;
  }
  if (patches !== undefined) {
    if (
      !Array.isArray(patches) ||
      patches.length > MAX_CHANGE_ITEMS ||
      !patches.every((item) => isRecord(item) && typeof item.id === 'string')
    )
      return null;
    changes.patches = patches;
  }
  if (remove !== undefined) {
    if (
      !Array.isArray(remove) ||
      remove.length > MAX_CHANGE_ITEMS ||
      !remove.every((id) => typeof id === 'string' && id.length <= 64)
    )
      return null;
    changes.remove = remove as string[];
  }
  if (screen !== undefined) {
    if (!isRecord(screen)) return null;
    changes.screen = screen;
  }
  return changes;
}

function rawText(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8');
  return data.toString('utf8');
}
