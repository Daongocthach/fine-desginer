/** Messages, peers and connections of the screen collaboration socket, and their parsers. */
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { WebSocket, type RawData } from 'ws';
import type { ProjectChangeScope } from '../../common/realtime/project-changes';

export const MAX_SELECTION_IDS = 2000;
const MAX_CHANGE_ITEMS = 5000;
export const LOCALE_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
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
      /** `agent` when the AI designer or an MCP client saved. */
      source: 'agent' | null;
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

export interface Room {
  screenId: string;
  projectId: string;
  connections: Set<CollaborationConnection>;
}
export function badRequest(message: string): CollaborationServerMessage {
  return { type: 'error', code: 'BAD_REQUEST', message };
}
/** `null` (no locale), a valid locale, or `undefined` when invalid. */
export function parseLocale(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.length > 35) return undefined;
  return LOCALE_PATTERN.test(value) ? value : undefined;
}
export function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
/**
 * Shape check only: the relayed widgets are applied by other editors and
 * validated in full when one of them saves the design.
 */
export function parseChanges(
  message: Record<string, unknown>,
): RelayedChanges | null {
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
export function rawText(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8');
  return data.toString('utf8');
}
/** Messages are skipped for a client that has this much queued. */
export const MAX_BUFFERED_BYTES = 8 * 1024 * 1024;
export interface JwtPayload {
  sub: string;
  username: string;
  role: string;
  sid: string;
  exp?: number;
}
