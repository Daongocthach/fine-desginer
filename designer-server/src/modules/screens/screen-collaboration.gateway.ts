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
} from '../../common/realtime/project-changes';
import { PrismaService } from '../../database/prisma.service';
import { JwtStrategy } from '../auth/jwt.strategy';
import {
  ScreenDesignEvents,
  type ScreenDesignSavedEvent,
} from './screen-design-events.service';
import {
  badRequest,
  CollaborationConnection,
  CollaborationPeer,
  CollaborationServerMessage,
  JwtPayload,
  parseLocale,
  rawText,
  Room,
} from './screen-collaboration-protocol';
import {
  broadcast,
  relayChanges,
  relayCursor,
  relayLocale,
  relaySelection,
} from './screen-collaboration-relay';
export { MAX_BUFFERED_BYTES } from './screen-collaboration-protocol';
export type { JwtPayload } from './screen-collaboration-protocol';
export { CollaborationConnection } from './screen-collaboration-protocol';
export type {
  CollaborationPeer,
  CollaborationServerMessage,
} from './screen-collaboration-protocol';

/** WebSocket path (below the global /api prefix). */
export const SCREEN_COLLAB_WS_PATH = '/api/screens/collaboration/ws';
/** Close code for a missing, invalid or expired token (as the tag sockets). */
export const COLLAB_WS_CLOSE_UNAUTHORIZED = 4401;

const AUTH_TIMEOUT_MS = 5_000;
const REVALIDATE_MS = 60_000;
const HEARTBEAT_MS = 30_000;
/** A paste of many widgets fits; anything larger is refused by `ws`. */
const MAX_PAYLOAD_BYTES = 4 * 1024 * 1024;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PERMISSION_RANK = { VIEW: 1, EDIT: 2, ADMIN: 3 } as const;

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
        relayCursor(connection, message);
        return;
      case 'selection':
        relaySelection(connection, message);
        return;
      case 'locale':
        relayLocale(connection, message);
        return;
      case 'changes':
        relayChanges(connection, message);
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
      broadcast(room, { type: 'peer-updated', peer: connection.peer });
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
    broadcast(room, { type: 'peer-joined', peer }, connection);
  }

  private leave(connection: CollaborationConnection): void {
    const room = connection.room;
    const peer = connection.peer;
    connection.room = undefined;
    connection.peer = undefined;
    if (!room || !peer) return;
    room.connections.delete(connection);
    if (!room.connections.size) this.rooms.delete(room.screenId);
    else broadcast(room, { type: 'peer-left', peerId: peer.peerId });
  }

  private saved(event: ScreenDesignSavedEvent): void {
    const room = this.rooms.get(event.screenId);
    if (!room) return;
    broadcast(room, {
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
      if (!event.userId) broadcast(room, message);
      else
        for (const connection of room.connections)
          if (connection.user?.id === event.userId) connection.send(message);
    }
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
