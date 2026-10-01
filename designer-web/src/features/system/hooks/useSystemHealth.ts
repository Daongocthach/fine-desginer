import { useQuery } from '@tanstack/react-query'
import { checkAiHealth, checkBackendHealth, checkRedisHealth } from '../services'
import { healthKeys } from '../system.keys'

export function useBackendHealth() {
  return useQuery({ queryKey: healthKeys.backend(), queryFn: ({ signal }) => checkBackendHealth(signal) })
}

export function useAiHealth() {
  return useQuery({ queryKey: healthKeys.ai(), queryFn: ({ signal }) => checkAiHealth(signal) })
}

export function useRedisHealth() {
  return useQuery({ queryKey: healthKeys.redis(), queryFn: ({ signal }) => checkRedisHealth(signal) })
}
