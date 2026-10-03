import i18n from '@/i18n/config'

export interface ApiErrorOptions {
  status?: number
  code?: string
  /** Individual messages returned by the server, e.g. one per failed validation rule. */
  details?: string[]
  cause?: unknown
}

/** Error thrown by the HTTP client. `message` is always safe to show to the user. */
export class ApiError extends Error {
  readonly status?: number
  readonly code?: string
  readonly details: string[]

  constructor(message: string, { status, code, details = [], cause }: ApiErrorOptions = {}) {
    super(message, cause === undefined ? undefined : { cause })
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toMessages(value: unknown): string[] {
  if (typeof value === 'string') return value ? [value] : []
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string' && item !== '')
  return []
}

/**
 * Reads the messages of a server error body. The API returns either
 * `{ message: string }` or the NestJS shape `{ message: { message: string | string[] } }`.
 */
export function extractErrorMessages(body: unknown): string[] {
  if (!isRecord(body)) return []
  const direct = toMessages(body.message)
  if (direct.length > 0) return direct
  return isRecord(body.message) ? toMessages(body.message.message) : []
}

/** Converts a failed response into an `ApiError`, falling back to `fallback` when the body has no message. */
export async function toApiError(response: Response, fallback: string): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => null)
  const messages = extractErrorMessages(body)
  return new ApiError(messages.length > 0 ? messages.join(', ') : fallback, {
    status: response.status,
    code: extractErrorCode(body),
    details: messages,
  })
}

/** Machine-readable error code (`{ code }` or the NestJS shape `{ message: { code } }`), e.g. `RELEASE_OUTDATED`. */
export function extractErrorCode(body: unknown): string | undefined {
  if (!isRecord(body)) return undefined
  if (typeof body.code === 'string') return body.code
  return isRecord(body.message) && typeof body.message.code === 'string' ? body.message.code : undefined
}

/** True for aborted requests and for requests discarded because they belonged to a previous session. */
export function isAbortError(error: unknown): boolean {
  return (error instanceof DOMException || error instanceof Error) && error.name === 'AbortError'
}

/** The message of `error` when it has one, otherwise `fallback`. */
export function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

/** Rejection used when a response arrives after the session it was sent for has ended. */
export function createCancelledSessionError(): DOMException {
  return new DOMException(i18n.t('errors.sessionCancelled'), 'AbortError')
}
