/** Messages, watches and connections of the node values socket (NodeValuesGateway), and their helpers. */
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { WebSocket, type RawData } from 'ws';
import type {
  OpcUaConnectionConfig,
  OpcUaReadResult,
} from './opc-ua-client.service';
import type { OpcUaSubscription } from './opc-ua-subscription';
import { Role } from '../../common/enums/role.enum';
import { HttpException } from '@nestjs/common';

/** Permission needed, as for GET /projects/:projectId/datasources/:id/browse. */
const REQUIRED_PERMISSION = 'designer.access';
export interface JwtPayload {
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
export class Watch {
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

export class Connection {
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

export function canBrowse(user: AuthUser): boolean {
  return (
    user.role === Role.ADMIN ||
    (user.permissions ?? []).includes(REQUIRED_PERMISSION)
  );
}
export function errorMessage(
  id: number,
  error: unknown,
): NodeValuesServerMessage {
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
export function rawText(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8');
  return data.toString('utf8');
}
