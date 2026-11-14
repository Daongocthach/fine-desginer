import { useQueries } from '@tanstack/react-query'
import type { DesignerWidget } from '@/features/widgets/types'
import { listScreenWidgets } from '@/features/widgets/services'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { remapTagIds, type PopupTagMap } from '@/features/widgets/utils/popup-params.utils'

/** Subscribe every visible popup, including the layers below the active dialog. */
export function usePopupScreenWidgets(
  stack: string[],
  tagMaps: Readonly<Record<string, PopupTagMap | undefined>>,
  published?: Record<string, DesignerWidget[]>,
) {
  const queries = useQueries({
    queries: stack.map((id) => ({
      queryKey: widgetKeys.screen(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => listScreenWidgets(id, signal),
      enabled: !published,
    })),
  })
  const sources = stack.map((id, index) => published?.[id] ?? queries[index]?.data)
  return sources.flatMap((widgets, index) => remapTagIds(widgets ?? [], tagMaps[stack[index]]))
}
