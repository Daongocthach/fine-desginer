import { BadRequestException } from '@nestjs/common';
import type { HttpApiSavedVariable } from './http-api-save-variables';
import type { HttpApiSendOutcome } from './http-api-auth.service';
import type { HttpApiSendResult } from './http-api.client';

type HttpApiCallBody =
  | { success: true; data: unknown; status: number }
  | { success: false; message: string; status?: number };

export type HttpApiCallResponse = HttpApiCallBody & {
  savedVariables?: HttpApiSavedVariable[];
};

/**
 * Answer of a saved HTTP API call, shared by the designer and runtime
 * endpoints. Non-2xx and transport failures are reported in the body with
 * status 200, so the script side sees one shape for every failure.
 */
export function httpApiCallResponse(
  result: HttpApiSendOutcome,
): HttpApiCallResponse {
  const response = callBody(result);
  return result.savedVariables
    ? { ...response, savedVariables: result.savedVariables }
    : response;
}

function callBody(result: HttpApiSendResult): HttpApiCallBody {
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

/**
 * Runs a saved HTTP API call (`send`) and maps it to the call response. A
 * BadRequest (invalid config or a missing variable) is a failed call; other
 * errors, such as an unknown name (404), propagate.
 */
export async function callSavedHttpApi(
  send: () => Promise<HttpApiSendOutcome>,
): Promise<HttpApiCallResponse> {
  try {
    return httpApiCallResponse(await send());
  } catch (error) {
    if (error instanceof BadRequestException)
      return { success: false, message: error.message };
    throw error;
  }
}
