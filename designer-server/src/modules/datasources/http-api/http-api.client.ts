import { Injectable } from '@nestjs/common';
import { applyHttpApiVars, type HttpApiVars } from './http-api-vars';
import { httpApiConfig } from './http-api.config';
import { httpJsonToTable, type CellTable } from './http-json-to-table';
import { readHttpApiBody, requestHttpApi } from './http-api-transport';

export { withJsonContentType } from './http-api-body';

export type HttpApiOutcome = CellTable & { success: boolean; message?: string };
export type HttpApiFetchOutcome =
  { success: true; json: unknown } | { success: false; message: string };

/** Raw answer of one request; `success` means an HTTP response arrived. */
export type HttpApiSendResult =
  | {
      success: true;
      status: number;
      statusText: string;
      durationMs: number;
      headers: Record<string, string>;
      body: string;
      json?: unknown;
      truncated: false;
    }
  | { success: false; message: string; durationMs: number };

@Injectable()
export class HttpApiClient {
  async fetchJson(raw: Record<string, unknown>): Promise<HttpApiFetchOutcome> {
    const config = httpApiConfig(raw);
    const sent = await requestHttpApi(config);
    if (!sent.success) return sent;
    const { response } = sent;
    if (!response.ok) {
      await response.body?.cancel();
      return { success: false, message: `HTTP ${response.status}` };
    }
    const body = await readHttpApiBody(response);
    if (!body.success) return body;
    let json: unknown;
    try {
      json = JSON.parse(body.bytes.toString('utf8')) as unknown;
    } catch {
      return { success: false, message: 'invalid JSON' };
    }
    return { success: true, json };
  }

  /**
   * Sends a saved or draft request with `{{name}}` values applied. Unlike
   * `fetchJson`, the raw answer is returned for any HTTP status.
   */
  async send(
    raw: Record<string, unknown>,
    vars: HttpApiVars = {},
  ): Promise<HttpApiSendResult> {
    const started = Date.now();
    const elapsed = () => Date.now() - started;
    const config = httpApiConfig(applyHttpApiVars(httpApiConfig(raw), vars));
    const sent = await requestHttpApi(config);
    if (!sent.success)
      return { success: false, message: sent.message, durationMs: elapsed() };
    const body = await readHttpApiBody(sent.response);
    if (!body.success)
      return { success: false, message: body.message, durationMs: elapsed() };
    const text = body.bytes.toString('utf8');
    let parsed: { json: unknown } | undefined;
    try {
      parsed = { json: JSON.parse(text) as unknown };
    } catch {
      parsed = undefined;
    }
    return {
      success: true,
      status: sent.response.status,
      statusText: sent.response.statusText,
      durationMs: elapsed(),
      headers: Object.fromEntries(sent.response.headers.entries()),
      body: text,
      truncated: false,
      ...parsed,
    };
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
      return {
        success: true,
        ...httpJsonToTable(result.json, config.rowsPath),
      };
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
