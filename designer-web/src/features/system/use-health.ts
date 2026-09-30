import { useQuery } from '@tanstack/react-query'
import { healthApi } from '@/api/health.api'

export function useSystemHealth() {
  return useQuery({ queryKey: ['system', 'health'], queryFn: healthApi.check })
}

export function useAiHealth() {
  return useQuery({ queryKey: ['system', 'health', 'ai'], queryFn: healthApi.checkAi })
}

export function useRedisHealth() {
  return useQuery({ queryKey: ['system', 'health', 'redis'], queryFn: healthApi.checkRedis })
}
