import { useCallback, useMemo } from 'react'
import type { ProjectGlossaryTerm, ProjectPublication, WidgetTranslation } from '@/features/projects/types'
import type { DesignerWidget } from '@/features/widgets/types'
import { embeddedScreenInfoOf, localizeEmbeddedWidgets } from '@/features/widgets/utils/embedded-screen.utils'
import { screenContainerTagIds } from '@/features/widgets/utils/screen-container.utils'
import type { EmbeddedScreenInfo } from '@/features/widgets/hooks/useEmbeddedScreen'

interface RuntimeEmbeddedScreensOptions {
  snapshot?: ProjectPublication['snapshot']
  /** Screen being shown: the root of the embedding path. */
  screenId?: string
  /** Widgets of the shown screen (popup-remapped), whose containers' screens are read. */
  widgets: DesignerWidget[]
  locale?: string
  defaultLocale?: string
  translations: WidgetTranslation[]
  glossary: ProjectGlossaryTerm[]
}

/**
 * Screens a SCREEN_CONTAINER can show, from the published snapshot (no designer
 * API at runtime), with the tags they read. Localized once per screen.
 */
export function useRuntimeEmbeddedScreens({
  snapshot,
  screenId,
  widgets,
  locale,
  defaultLocale,
  translations,
  glossary,
}: RuntimeEmbeddedScreensOptions) {
  // Every screen localized once per snapshot and language, as the main screen is.
  const localized = useMemo(() => {
    const map = new Map<string, DesignerWidget[]>()
    for (const [id, source] of Object.entries(snapshot?.widgetsByScreen ?? {})) {
      map.set(id, localizeEmbeddedWidgets(source, { translations, glossary, locale, defaultLocale }))
    }
    return map
  }, [defaultLocale, glossary, locale, snapshot, translations])
  const infos = useMemo(() => {
    const map = new Map<string, EmbeddedScreenInfo>()
    for (const screen of snapshot?.screens ?? []) map.set(screen.id, embeddedScreenInfoOf(screen, snapshot?.project))
    return map
  }, [snapshot])

  const getScreenWidgets = useCallback((id: string) => localized.get(id), [localized])
  const getScreenInfo = useCallback((id: string) => infos.get(id), [infos])
  const tagIds = useMemo(
    () => screenContainerTagIds(widgets, getScreenWidgets, { screenId }),
    [getScreenWidgets, screenId, widgets],
  )
  return { getScreenWidgets, getScreenInfo, tagIds }
}
