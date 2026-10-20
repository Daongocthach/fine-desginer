import { api } from '@/services/api'
import type { AccessToken, CreateAccessTokenPayload, CreatedAccessToken } from '../types/access-token.types'

export function listAccessTokens(signal?: AbortSignal) {
  return api.get<AccessToken[]>('/access-tokens', { signal })
}

export function createAccessToken(payload: CreateAccessTokenPayload) {
  return api.post<CreatedAccessToken>('/access-tokens', payload)
}

export function revokeAccessToken(id: string) {
  return api.delete<void>(`/access-tokens/${id}`)
}
