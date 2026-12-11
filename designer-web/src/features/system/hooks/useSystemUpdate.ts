import { useQuery } from '@tanstack/react-query'
import { fetchSystemUpdate } from '../services'
import { systemUpdateKeys } from '../system.keys'

export function useSystemUpdate(enabled = true) {
  return useQuery({
    queryKey: systemUpdateKeys.status(),
    queryFn: ({ signal }) => fetchSystemUpdate(signal),
    enabled,
    staleTime: 60_000,
  })
}
