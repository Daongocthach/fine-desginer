import type { HttpApiSendResult } from '../types/rest-api.types'

export type SuccessfulSend = Extract<HttpApiSendResult, { success: true }>

/** Body text as shown: pretty JSON when the server parsed it, otherwise the raw text. */
export function responseBodyText(result: SuccessfulSend): string {
  return result.json === undefined ? result.body : JSON.stringify(result.json, null, 2)
}

/** Pretty-printed JSON of a text, or null when it is not JSON. */
export function formatJsonText(text: string): string | null {
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return null
  }
}

export type StatusTone = 'success' | 'redirect' | 'clientError' | 'serverError' | 'other'

export function statusTone(status: number): StatusTone {
  if (status >= 200 && status < 300) return 'success'
  if (status >= 300 && status < 400) return 'redirect'
  if (status >= 400 && status < 500) return 'clientError'
  if (status >= 500) return 'serverError'
  return 'other'
}

export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
