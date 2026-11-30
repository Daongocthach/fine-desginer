import { useQuery } from '@tanstack/react-query'
import { checkAiHealth, checkBackendHealth } from '../services'
import { healthKeys } from '../system.keys'

interface HealthQueryOptions {
  /** Set to `false` to defer the probe (e.g. until a panel is opened). */
  enabled?: boolean
  /** Poll every N ms (e.g. the live resources card on the settings page). */
  refetchInterval?: number
}

export function useBackendHealth({ enabled = true, refetchInterval }: HealthQueryOptions = {}) {
  return useQuery({
    queryKey: healthKeys.backend(),
    queryFn: ({ signal }) => checkBackendHealth(signal),
    enabled,
    refetchInterval,
  })
}

export function useAiHealth({ enabled = true }: HealthQueryOptions = {}) {
  return useQuery({ queryKey: healthKeys.ai(), queryFn: ({ signal }) => checkAiHealth(signal), enabled })
}
