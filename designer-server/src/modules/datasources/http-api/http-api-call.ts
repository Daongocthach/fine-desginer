import { BadRequestException } from '@nestjs/common';
import type { HttpApiVars } from './http-api-vars';
import type { HttpApiSendResult } from './http-api.client';

export type HttpApiCallResponse =
  | { success: true; data: unknown; status: number }
  | { success: false; message: string; status?: number };

/**
 * Answer of a saved HTTP API call, shared by the designer and runtime
 * endpoints. Non-2xx and transport failures are reported in the body with
 * status 200, so the script side sees one shape for every failure.
 */
export function httpApiCallResponse(
  result: HttpApiSendResult,
): HttpApiCallResponse {
  if (!result.success) return { success: false, message: result.message };
  const { status, body, json } = result;
  if (status < 200 || status > 299)
    return { success: false, message: `HTTP ${status}`, status };
  return {
    success: true,
    data: body === '' ? null : json !== undefined ? json : body,
    status,
  };
}

/** Sends a saved HTTP API with vars; a missing variable is a failed call. */
export async function callSavedHttpApi(
  http: {
    send(
      raw: Record<string, unknown>,
      vars?: HttpApiVars,
    ): Promise<HttpApiSendResult>;
  },
  config: Record<string, unknown>,
  vars: HttpApiVars = {},
): Promise<HttpApiCallResponse> {
  try {
    return httpApiCallResponse(await http.send(config, vars));
  } catch (error) {
    if (error instanceof BadRequestException)
      return { success: false, message: error.message };
    throw error;
  }
}
