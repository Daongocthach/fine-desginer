import { useQuery } from '@tanstack/react-query'
import { healthApi } from '@/api/health.api'

export function useSystemHealth() {
  return useQuery({ queryKey: ['system', 'health'], queryFn: healthApi.check })
}
