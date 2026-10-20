import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createAccessToken, listAccessTokens, revokeAccessToken } from '../services/access-tokens.service'
import { settingsKeys } from '../settings.keys'
import type { CreateAccessTokenPayload } from '../types/access-token.types'

export function useAccessTokens() {
  return useQuery({ queryKey: settingsKeys.accessTokens(), queryFn: ({ signal }) => listAccessTokens(signal) })
}

export function useCreateAccessToken() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateAccessTokenPayload) => createAccessToken(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: settingsKeys.accessTokens() }),
  })
}

export function useRevokeAccessToken() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => revokeAccessToken(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: settingsKeys.accessTokens() }),
  })
}
