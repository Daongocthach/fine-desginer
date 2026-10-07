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

export function normalizeTls<T extends { tlsEnabled: boolean; tlsVerifyCertificate: boolean }>(
  config: T,
): T {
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
