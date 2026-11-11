import { useQueries } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import type { ProjectGlossaryTerm, WidgetTranslation } from '@/features/projects/types'
import type { ProjectScreenDefaults } from '@/features/screens/utils/screen-theme.utils'
import { listScreenWidgets } from '@/features/widgets/services'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import type { EmbeddedScreenInfo } from '@/features/widgets/hooks/useEmbeddedScreen'
import type { DesignerWidget } from '@/features/widgets/types'
import { embeddedScreenInfoOf, localizeEmbeddedWidgets } from '@/features/widgets/utils/embedded-screen.utils'
import { screenContainerTagIds, screenContainerTargetIds } from '@/features/widgets/utils/screen-container.utils'
import type { Screen } from '../types'

/** Widgets of several screens, fetched with the keys of `useScreenWidgets` (shared cache). */
function useScreensWidgets(ids: string[]): Map<string, DesignerWidget[]> {
  const data = useQueries({
    queries: ids.map((id) => ({
      queryKey: widgetKeys.screen(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => listScreenWidgets(id, signal),
    })),
    combine: (results) => results.map((result) => result.data),
  })
  return useMemo(() => {
    const map = new Map<string, DesignerWidget[]>()
    ids.forEach((id, index) => {
      const widgets = data[index]
      if (widgets) map.set(id, widgets)
    })
    return map
  }, [data, ids])
}

/** Screens reached from `widgets` through containers, one fetch level at a time (the depth limit of containers). */
function useEmbeddedLevels(widgets: DesignerWidget[]): Map<string, DesignerWidget[]>[] {
  const first = useScreensWidgets(useMemo(() => screenContainerTargetIds(widgets), [widgets]))
  const second = useScreensWidgets(useMemo(() => nextTargetIds(first), [first]))
  const third = useScreensWidgets(useMemo(() => nextTargetIds(second), [second]))
  return useMemo(() => [first, second, third], [first, second, third])
}

function nextTargetIds(levels: Map<string, DesignerWidget[]>): string[] {
  const ids = new Set<string>()
  for (const widgets of levels.values()) for (const id of screenContainerTargetIds(widgets)) ids.add(id)
  return [...ids]
}

interface PreviewEmbeddedScreensOptions {
  screenId?: string
  widgets: DesignerWidget[]
  screens?: Screen[]
  screenDefaults?: ProjectScreenDefaults
  locale?: string
  defaultLocale?: string
  translations: WidgetTranslation[]
  glossary: ProjectGlossaryTerm[]
}

/** Screens a SCREEN_CONTAINER of the previewed screen can show, with the tags they read. */
export function usePreviewEmbeddedScreens({
  screenId,
  widgets,
  screens,
  screenDefaults,
  locale,
  defaultLocale,
  translations,
  glossary,
}: PreviewEmbeddedScreensOptions) {
  const levels = useEmbeddedLevels(widgets)
  const infos = useMemo(() => {
    const map = new Map<string, EmbeddedScreenInfo>()
    for (const screen of screens ?? []) map.set(screen.id, embeddedScreenInfoOf(screen, screenDefaults))
    return map
  }, [screenDefaults, screens])
  // Every fetched screen localized once per language, as the preview's own screen is.
  const localized = useMemo(() => {
    const map = new Map<string, DesignerWidget[]>()
    for (const level of levels) {
      for (const [id, source] of level) {
        map.set(id, localizeEmbeddedWidgets(source, { translations, glossary, locale, defaultLocale }))
      }
    }
    return map
  }, [defaultLocale, glossary, levels, locale, translations])

  const getScreenWidgets = useCallback((id: string) => localized.get(id), [localized])
  const getScreenInfo = useCallback((id: string) => infos.get(id), [infos])
  const tagIds = useMemo(
    () => screenContainerTagIds(widgets, getScreenWidgets, { screenId }),
    [getScreenWidgets, screenId, widgets],
  )
  return { getScreenWidgets, getScreenInfo, tagIds }
}
