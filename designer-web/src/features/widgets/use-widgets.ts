import { useQuery } from '@tanstack/react-query'
import { widgetsApi } from '@/api/widgets.api'

export const widgetKeys = { screen: (screenId: string) => ['widgets', 'screen', screenId] as const }

export function useScreenWidgets(screenId?: string) {
  return useQuery({
    queryKey: widgetKeys.screen(screenId ?? ''),
    queryFn: () => widgetsApi.listByScreen(screenId!),
    enabled: Boolean(screenId),
  })
}
