import { httpApiRequestParts } from './http-api-body';
import type { HttpApiConfig } from './http-api.config';

export const HTTP_API_TIMEOUT_MS = 10_000;
export const HTTP_API_LIMIT = 2 * 1024 * 1024;

export type HttpApiTransportFailure = { success: false; message: string };

/** Safe message for a transport error; the details stay out of responses. */
export function httpApiFailureMessage(error: unknown): string {
  const name =
    error && typeof error === 'object' && 'name' in error
      ? error.name
      : undefined;
  return name === 'TimeoutError' || name === 'AbortError'
    ? 'request timeout'
    : 'HTTP request failed';
}

/** Sends the request and checks where it finally landed (redirects). */
export async function requestHttpApi(
  config: HttpApiConfig,
): Promise<{ success: true; response: Response } | HttpApiTransportFailure> {
  const parts = httpApiRequestParts(config);
  try {
    const response = await fetch(config.url, {
      method: config.method,
      headers: parts.headers,
      body: parts.body,
      signal: AbortSignal.timeout(HTTP_API_TIMEOUT_MS),
      redirect: 'follow',
    });
    if (
      response.url &&
      !['http:', 'https:'].includes(new URL(response.url).protocol)
    )
      return { success: false, message: 'Invalid URL' };
    return { success: true, response };
  } catch (error) {
    return { success: false, message: httpApiFailureMessage(error) };
  }
}

/** Reads the whole body, refusing and cancelling beyond the 2 MB limit. */
export async function readHttpApiBody(
  response: Response,
): Promise<{ success: true; bytes: Buffer } | HttpApiTransportFailure> {
  try {
    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader)
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > HTTP_API_LIMIT) {
            await reader.cancel();
            return { success: false, message: 'response too large' };
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
    return { success: true, bytes: Buffer.concat(chunks) };
  } catch (error) {
    return { success: false, message: httpApiFailureMessage(error) };
  }
}
