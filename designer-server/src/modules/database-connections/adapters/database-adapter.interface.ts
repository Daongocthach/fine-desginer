import {
  DatabaseTestErrorCode,
  DatabaseType,
} from '../database-connections.constants';
import { ResolvedDatabaseConfig } from '../database-connection-config.utils';

export interface DatabaseTestSession {
  connect(): Promise<void>;
  ping(): Promise<void>;
  close(): Promise<void>;
  destroy(): void;
  isClosed(): boolean;
  whenClosed(): Promise<void>;
}

export interface ErrorLike {
  name?: string;
  code?: string | number;
  errno?: number;
  number?: number;
  sqlState?: string;
  message?: string;
  serverErrorNumbers?: number[];
}

export interface DatabaseAdapter {
  readonly type: DatabaseType;
  createSession(config: ResolvedDatabaseConfig): DatabaseTestSession;
  classifyDriverError(
    error: ErrorLike,
    context: { phase: 'connect' | 'query'; tlsEnabled: boolean },
  ): DatabaseTestErrorCode | undefined;
}
