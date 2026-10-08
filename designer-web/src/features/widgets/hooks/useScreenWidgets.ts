import { useQuery } from '@tanstack/react-query'
import { listScreenWidgets } from '../services'
import { widgetKeys } from '../widgets.keys'

export function useScreenWidgets(screenId?: string, options: { refetchOnMount?: boolean | 'always' } = {}) {
  return useQuery({
    queryKey: widgetKeys.screen(screenId ?? ''),
    queryFn: ({ signal }) => listScreenWidgets(screenId ?? '', signal),
    enabled: Boolean(screenId),
    ...options,
  })
}
