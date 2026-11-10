import { Injectable } from '@nestjs/common';
import { httpApiConfig } from './http-api.config';
import { httpJsonToTable, type CellTable } from './http-json-to-table';

export type HttpApiOutcome = CellTable & { success: boolean; message?: string };
export type HttpApiFetchOutcome =
  | { success: true; json: unknown }
  | { success: false; message: string };

const LIMIT = 2 * 1024 * 1024;

@Injectable()
export class HttpApiClient {
  async fetchJson(raw: Record<string, unknown>): Promise<HttpApiFetchOutcome> {
    const config = httpApiConfig(raw);
    const failure = (message: string): HttpApiFetchOutcome => ({
      success: false,
      message,
    });
    try {
      const response = await fetch(config.url, {
        method: config.method,
        headers: config.headers,
        body: config.body,
        signal: AbortSignal.timeout(10000),
        redirect: 'follow',
      });
      if (
        response.url &&
        !['http:', 'https:'].includes(new URL(response.url).protocol)
      )
        return failure('Invalid URL');
      if (!response.ok) {
        await response.body?.cancel();
        return failure(`HTTP ${response.status}`);
      }
      const reader = response.body?.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      if (reader)
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > LIMIT) {
              await reader.cancel();
              return failure('response too large');
            }
            chunks.push(value);
          }
        } finally {
          reader.releaseLock();
        }
      let json: unknown;
      try {
        json = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
      } catch {
        return failure('invalid JSON');
      }
      return { success: true, json };
    } catch (error) {
      const name =
        error && typeof error === 'object' && 'name' in error
          ? error.name
          : undefined;
      return failure(
        name === 'TimeoutError' || name === 'AbortError'
          ? 'request timeout'
          : 'HTTP request failed',
      );
    }
  }

  async execute(raw: Record<string, unknown>): Promise<HttpApiOutcome> {
    const config = httpApiConfig(raw);
    const result = await this.fetchJson(raw);
    if (!result.success) {
      return {
        success: false,
        message: result.message,
        columns: [],
        rows: [],
        truncated: false,
      };
    }
    try {
      return { success: true, ...httpJsonToTable(result.json, config.rowsPath) };
    } catch {
      return {
        success: false,
        message: 'rowsPath not found',
        columns: [],
        rows: [],
        truncated: false,
      };
    }
  }
}
