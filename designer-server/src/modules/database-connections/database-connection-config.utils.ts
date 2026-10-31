import { BadRequestException } from '@nestjs/common';
import {
  DatabaseType,
  DEFAULT_CONNECT_TIMEOUT_MS,
  DEFAULT_TLS_ENABLED,
  DEFAULT_TLS_VERIFY_CERTIFICATE,
} from './database-connections.constants';

export interface ResolvedDatabaseConfig {
  type: DatabaseType;
  host: string;
  port: number;
  databaseName: string;
  username: string;
  password: string;
  tlsEnabled: boolean;
  tlsVerifyCertificate: boolean;
  connectTimeoutMs: number;
}

export type ConfigBase = Pick<
  ResolvedDatabaseConfig,
  'tlsEnabled' | 'tlsVerifyCertificate' | 'connectTimeoutMs'
>;

export const SCHEMA_DEFAULTS: ConfigBase = {
  tlsEnabled: DEFAULT_TLS_ENABLED,
  tlsVerifyCertificate: DEFAULT_TLS_VERIFY_CERTIFICATE,
  connectTimeoutMs: DEFAULT_CONNECT_TIMEOUT_MS,
};

export function normalizeTls<
  T extends { tlsEnabled: boolean; tlsVerifyCertificate: boolean },
>(config: T): T {
  if (!config.tlsEnabled) {
    return {
      ...config,
      tlsVerifyCertificate: true,
    };
  }
  return config;
}

export function resolveConfig(
  dto: {
    type: DatabaseType;
    host: string;
    port: number;
    databaseName: string;
    username: string;
    tlsEnabled?: boolean;
    tlsVerifyCertificate?: boolean;
    connectTimeoutMs?: number;
  },
  password: string,
  base: ConfigBase = SCHEMA_DEFAULTS,
): ResolvedDatabaseConfig {
  const filled = {
    type: dto.type,
    host: dto.host,
    port: dto.port,
    databaseName: dto.databaseName,
    username: dto.username,
    password,
    tlsEnabled: dto.tlsEnabled ?? base.tlsEnabled,
    tlsVerifyCertificate: dto.tlsVerifyCertificate ?? base.tlsVerifyCertificate,
    connectTimeoutMs: dto.connectTimeoutMs ?? base.connectTimeoutMs,
  };
  return normalizeTls(filled);
}

export function savedBaseOf(row: {
  tlsEnabled: boolean;
  tlsVerifyCertificate: boolean;
  connectTimeoutMs: number;
}): ConfigBase {
  return {
    tlsEnabled: row.tlsEnabled,
    tlsVerifyCertificate: row.tlsVerifyCertificate,
    connectTimeoutMs: row.connectTimeoutMs,
  };
}

type ConnectionTarget = Pick<
  ResolvedDatabaseConfig,
  'host' | 'port' | 'username' | 'tlsEnabled' | 'tlsVerifyCertificate'
> & { type: string };

/**
 * The saved password is only sent to the server it was saved for: another
 * type, host, port or user, or weaker TLS, needs the password typed again,
 * else anyone who may edit the connection could send it to a host they own.
 */
export function assertSavedPasswordReusable(
  saved: ConnectionTarget,
  next: ConnectionTarget,
): void {
  const tlsWeakened =
    (saved.tlsEnabled && !next.tlsEnabled) ||
    (saved.tlsEnabled &&
      saved.tlsVerifyCertificate &&
      !next.tlsVerifyCertificate);
  if (
    next.type !== saved.type ||
    next.host.trim().toLowerCase() !== saved.host.trim().toLowerCase() ||
    next.port !== saved.port ||
    next.username !== saved.username ||
    tlsWeakened
  )
    throw new BadRequestException({
      message: 'Enter the password again when the server, user or TLS changes',
      code: 'DATABASE_PASSWORD_REQUIRED',
    });
}
