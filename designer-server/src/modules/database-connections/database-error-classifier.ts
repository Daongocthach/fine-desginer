import {
  DatabaseAdapter,
  ErrorLike,
} from './adapters/database-adapter.interface';
import { DatabaseTestErrorCode } from './database-connections.constants';
import { DatabaseHostNotAllowedError } from './adapters/database-host-policy';

export class PhaseTimeoutError extends Error {
  constructor(readonly code: 'CONNECT_TIMEOUT' | 'TEST_TIMEOUT') {
    super(`Phase timed out: ${code}`);
    this.name = 'PhaseTimeoutError';
  }
}

export function collectErrorChain(
  error: unknown,
  depth = 5,
  visited = new Set<unknown>(),
): ErrorLike[] {
  if (!error || typeof error !== 'object' || visited.has(error) || depth <= 0) {
    return [];
  }
  visited.add(error);

  const raw = error as Record<string, unknown>;
  const item: ErrorLike = {};

  if (typeof raw.name === 'string') item.name = raw.name;
  if (typeof raw.code === 'string' || typeof raw.code === 'number')
    item.code = raw.code;
  if (typeof raw.errno === 'number') item.errno = raw.errno;
  if (typeof raw.number === 'number') item.number = raw.number;
  if (typeof raw.sqlState === 'string') item.sqlState = raw.sqlState;
  if (typeof raw.message === 'string') item.message = raw.message;
  if (
    Array.isArray(raw.serverErrorNumbers) &&
    raw.serverErrorNumbers.every((n) => Number.isInteger(n))
  ) {
    item.serverErrorNumbers = [...raw.serverErrorNumbers];
  }

  const results: ErrorLike[] = [item];

  if (raw.cause) {
    results.push(...collectErrorChain(raw.cause, depth - 1, visited));
  }
  if (raw.originalError) {
    results.push(...collectErrorChain(raw.originalError, depth - 1, visited));
  }
  if (Array.isArray(raw.errors)) {
    for (const sub of raw.errors) {
      results.push(...collectErrorChain(sub, depth - 1, visited));
    }
  }

  return results;
}

export function classifyTestError(
  error: unknown,
  adapter: DatabaseAdapter,
  context: { phase: 'connect' | 'query'; tlsEnabled: boolean },
): DatabaseTestErrorCode {
  if (error instanceof PhaseTimeoutError) {
    return error.code;
  }
  if (error instanceof DatabaseHostNotAllowedError) {
    return 'HOST_NOT_ALLOWED';
  }

  const chain = collectErrorChain(error);

  // 1. Adapter driver-specific error check
  for (const item of chain) {
    const classified = adapter.classifyDriverError(item, context);
    if (classified) {
      return classified;
    }
  }

  // 2. Common Node system / TLS error check across chain
  for (const item of chain) {
    const code = String(item.code ?? '');

    // TLS errors
    if (
      code.startsWith('ERR_TLS_') ||
      code.startsWith('ERR_SSL_') ||
      code.startsWith('CERT_') ||
      [
        'DEPTH_ZERO_SELF_SIGNED_CERT',
        'SELF_SIGNED_CERT_IN_CHAIN',
        'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
        'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
        'HOSTNAME_MISMATCH',
      ].includes(code) ||
      (code === 'EPROTO' && context.tlsEnabled)
    ) {
      return 'TLS_ERROR';
    }

    // Host errors
    if (['ENOTFOUND', 'EAI_AGAIN', 'EAI_NONAME'].includes(code)) {
      return 'HOST_NOT_FOUND';
    }

    // Connection refused
    if (code === 'ECONNREFUSED') {
      return 'CONNECTION_REFUSED';
    }

    // Timeout
    if (code === 'ETIMEDOUT' && context.phase === 'connect') {
      return 'CONNECT_TIMEOUT';
    }
  }

  return 'CONNECTION_FAILED';
}
