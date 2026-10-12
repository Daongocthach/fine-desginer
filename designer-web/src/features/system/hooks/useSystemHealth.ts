import { useQuery } from '@tanstack/react-query'
import { checkAiHealth, checkBackendHealth, checkRedisHealth } from '../services'
import { healthKeys } from '../system.keys'

interface HealthQueryOptions {
  /** Set to `false` to defer the probe (e.g. until a panel is opened). */
  enabled?: boolean
}

export function useBackendHealth({ enabled = true }: HealthQueryOptions = {}) {
  return useQuery({ queryKey: healthKeys.backend(), queryFn: ({ signal }) => checkBackendHealth(signal), enabled })
}

export function useAiHealth({ enabled = true }: HealthQueryOptions = {}) {
  return useQuery({ queryKey: healthKeys.ai(), queryFn: ({ signal }) => checkAiHealth(signal), enabled })
}

export function useRedisHealth({ enabled = true }: HealthQueryOptions = {}) {
  return useQuery({ queryKey: healthKeys.redis(), queryFn: ({ signal }) => checkRedisHealth(signal), enabled })
}
