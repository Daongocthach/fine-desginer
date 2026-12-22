import { ConsoleLogger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export type ErrorLogLevel = 'error' | 'warn';

export interface SystemErrorLogEntry {
  id: string;
  timestamp: string;
  level: ErrorLogLevel;
  context: string;
  message: string;
  stack?: string;
}

const MAX_ENTRIES = 500;

class ErrorLogStore {
  private readonly entries: SystemErrorLogEntry[] = [];

  record(
    level: ErrorLogLevel,
    message: unknown,
    context?: string,
    stack?: string,
  ): void {
    const text = formatMessage(message);
    if (!text) return;
    this.entries.unshift({
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      level,
      context: context?.trim() || 'System',
      message: text,
      ...(stack ? { stack } : {}),
    });
    if (this.entries.length > MAX_ENTRIES) {
      this.entries.length = MAX_ENTRIES;
    }
  }

  list(options: {
    level?: 'all' | ErrorLogLevel;
    search?: string;
    limit?: number;
  } = {}): { items: SystemErrorLogEntry[]; total: number } {
    const level = options.level ?? 'all';
    const q = (options.search ?? '').trim().toLowerCase();
    const limit = Math.min(Math.max(options.limit ?? 200, 1), MAX_ENTRIES);

    const filtered = this.entries.filter((entry) => {
      if (level !== 'all' && entry.level !== level) return false;
      if (!q) return true;
      return (
        entry.message.toLowerCase().includes(q) ||
        entry.context.toLowerCase().includes(q) ||
        (entry.stack?.toLowerCase().includes(q) ?? false)
      );
    });

    return {
      items: filtered.slice(0, limit),
      total: filtered.length,
    };
  }

  clear(): { cleared: number } {
    const cleared = this.entries.length;
    this.entries.length = 0;
    return { cleared };
  }
}

function formatMessage(message: unknown): string {
  if (typeof message === 'string') return message;
  if (message instanceof Error) return message.message;
  if (message === null || message === undefined) return '';
  try {
    return JSON.stringify(message);
  } catch {
    return String(message);
  }
}

export const errorLogStore = new ErrorLogStore();

/**
 * NestJS logger that forwards everything to ConsoleLogger while keeping a
 * ring buffer of warnings and errors for the Settings -> Error Logs screen.
 */
export class AppLogger extends ConsoleLogger {
  override error(message: unknown, ...optionalParams: unknown[]): void {
    super.error(message, ...optionalParams);
    const { context, stack } = extractErrorMeta(optionalParams, this.context);
    errorLogStore.record('error', message, context, stack);
  }

  override warn(message: unknown, ...optionalParams: unknown[]): void {
    super.warn(message, ...optionalParams);
    const last = optionalParams[optionalParams.length - 1];
    const context = typeof last === 'string' ? last : this.context;
    errorLogStore.record('warn', message, context);
  }
}

function extractErrorMeta(
  params: unknown[],
  fallbackContext?: string,
): { context?: string; stack?: string } {
  const strings = params.filter((p): p is string => typeof p === 'string');
  if (strings.length >= 2) {
    return { stack: strings[0], context: strings[strings.length - 1] };
  }
  if (strings.length === 1) {
    const only = strings[0];
    if (only.includes('\n')) return { stack: only, context: fallbackContext };
    return { context: only };
  }
  return { context: fallbackContext };
}
