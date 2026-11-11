import {
  screenBackground,
  screenThemeOf,
  type ProjectScreenDefaults,
} from '@/features/screens/utils/screen-theme.utils'
import { applyGlossaryToWidgets, localizeWidgets } from '@/features/projects/utils'
import type { ProjectGlossaryTerm, WidgetTranslation } from '@/features/projects/types'
import type { DesignerWidget } from '../types'
import type { Screen } from '@/features/screens/types'
import type { EmbeddedScreenInfo } from '../hooks/useEmbeddedScreen'

/** Size, background and theme of a screen as an embedded screen shows them. */
export function embeddedScreenInfoOf(
  screen: Pick<Screen, 'width' | 'height' | 'background' | 'config'>,
  project?: ProjectScreenDefaults,
): EmbeddedScreenInfo {
  return {
    width: screen.width,
    height: screen.height,
    background: screenBackground(screen, project),
    theme: screenThemeOf(screen.config, project),
  }
}

export interface EmbeddedLocalization {
  translations: WidgetTranslation[]
  glossary: ProjectGlossaryTerm[]
  locale?: string
  defaultLocale?: string
}

/** Widgets of an embedded screen in the viewer's language, with the project glossary (as the main screen). */
export function localizeEmbeddedWidgets(
  source: DesignerWidget[],
  { translations, glossary, locale, defaultLocale }: EmbeddedLocalization,
): DesignerWidget[] {
  if (!locale || !defaultLocale) return source
  return applyGlossaryToWidgets(
    localizeWidgets(source, translations, locale, defaultLocale),
    glossary,
    locale,
    defaultLocale,
  )
}
