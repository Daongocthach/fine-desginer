import {
  screenBackground,
  screenThemeOf,
  type ProjectScreenDefaults,
} from '@/features/screens/utils/screen-theme.utils'
import { useProject } from '@/features/projects/hooks'
import { remapTagIds, type PopupTagMap } from '@/features/widgets/utils/popup-params.utils'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProjectGlossaryTerm, ProjectLanguage, WidgetTranslation } from '@/features/projects/types'
import { useScreen } from '@/features/screens/hooks'
import { WidgetRenderer } from '@/features/widgets/components/WidgetRenderer'
import { useScreenWidgets } from '@/features/widgets/hooks'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { applyGlossaryToWidgets, localizeWidgets } from '@/features/projects/utils'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget, TagWriter } from '@/features/widgets/types'
import { getErrorMessage } from '@/services/api'
import type { Screen } from '../types'

const NO_GLOSSARY: ProjectGlossaryTerm[] = []

interface RuntimePopupDialogProps {
  popupScreenId?: string
  /** Tags the opener passed (parameterized popup): popup tag id → shown tag id. */
  tagMap?: PopupTagMap
  projectId: string
  locale?: string
  languages: ProjectLanguage[]
  translations: WidgetTranslation[]
  /** Project glossary resolving `{t.key}` in the popup texts. */
  glossary?: ProjectGlossaryTerm[]
  values: TagValueSnapshot
  onLocaleChange?: (locale: string) => void
  onNavigate: (screenId: string) => void
  onOpenPopup: (screenId: string, tagMap?: PopupTagMap) => void
  onClose: () => void
  /** Writes tags for WRITE_TAG actions and writable controls of the popup screen. */
  onWriteTag?: TagWriter
  /** Screens of a published snapshot; without them the popup screen is loaded from the API. */
  screens?: Screen[]
  widgetsByScreen?: Record<string, DesignerWidget[]>
  /** Published project screen theme and background (runtime); preview reads the draft project. */
  screenDefaults?: ProjectScreenDefaults
}

/** A popup screen (legacy screen-type popup) opened by a widget action in preview or runtime. */

export function RuntimePopupDialog({
  popupScreenId,
  tagMap,
  projectId,
  locale,
  languages,
  translations,
  glossary = NO_GLOSSARY,
  values,
  onLocaleChange,
  onNavigate,
  onOpenPopup,
  onClose,
  onWriteTag,
  screens,
  widgetsByScreen,
  screenDefaults: publishedDefaults,
}: RuntimePopupDialogProps) {
  const { t } = useTranslation()
  const draftDefaults = useProject(publishedDefaults ? undefined : projectId).data
  const screenDefaults = publishedDefaults ?? draftDefaults
  const screenQuery = useScreen(screens ? undefined : popupScreenId)
  const widgetsQuery = useScreenWidgets(widgetsByScreen ? undefined : popupScreenId)
  const screen = screens?.find((item) => item.id === popupScreenId) ?? screenQuery.data
  const defaultLocale = languages.find((language) => language.isDefault)?.locale ?? languages[0]?.locale
  const widgets = useMemo(() => {
    const source = remapTagIds(
      popupScreenId ? (widgetsByScreen?.[popupScreenId] ?? widgetsQuery.data ?? []) : [],
      tagMap,
    )
    return locale && defaultLocale
      ? applyGlossaryToWidgets(
          localizeWidgets(source, translations, locale, defaultLocale),
          glossary,
          locale,
          defaultLocale,
        )
      : source
  }, [defaultLocale, glossary, locale, popupScreenId, tagMap, translations, widgetsByScreen, widgetsQuery.data])
  const error = screenQuery.error ?? widgetsQuery.error
  const invalidPopup = screen && (screen.projectId !== projectId || (screen.type as string) !== 'POPUP')

  return (
    <Dialog open={Boolean(popupScreenId)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] w-auto max-w-[calc(100vw-2rem)] gap-0 overflow-auto rounded-md border-border bg-card p-0 shadow-2xl"
        style={
          screen
            ? { width: Math.min(screen.width, typeof window === 'undefined' ? screen.width : window.innerWidth - 32) }
            : undefined
        }
      >
        <DialogTitle className="sr-only">{screen?.name ?? t('designer.palette.items.POPUP')}</DialogTitle>
        <DialogDescription className="sr-only">{t('runtime.popup.description')}</DialogDescription>
        {error || invalidPopup ? (
          <div
            role="alert"
            className="grid min-h-40 min-w-80 place-items-center p-8 text-center text-sm text-destructive"
          >
            {invalidPopup ? t('runtime.popup.invalidTarget') : getErrorMessage(error, t('runtime.popup.loadError'))}
          </div>
        ) : !screen || (!widgetsByScreen && widgetsQuery.isLoading) ? (
          <div role="status" className="grid min-h-40 min-w-80 place-items-center p-8 text-sm text-muted-foreground">
            {t('runtime.popup.loading')}
          </div>
        ) : (
          <div
            data-hmi-theme={screenThemeOf(screen.config, screenDefaults)}
            className="relative shrink-0 overflow-hidden"
            style={{
              width: screen.width,
              height: screen.height,
              backgroundColor: screenBackground(screen, screenDefaults),
            }}
          >
            {widgets.map((widget) => (
              <div
                key={widget.id}
                className="pointer-events-none [&>*]:pointer-events-auto"
                style={{
                  position: 'absolute',
                  left: widget.x,
                  top: widget.y,
                  width: widget.width,
                  height: widget.height,
                  transform: `rotate(${widget.rotation}deg)`,
                  zIndex: widget.zIndex,
                }}
              >
                <WidgetRenderer
                  projectId={projectId}
                  runtime
                  locale={locale}
                  projectLanguages={languages}
                  onLocaleChange={onLocaleChange}
                  widget={widget}
                  values={values}
                  onNavigate={onNavigate}
                  onOpenPopup={onOpenPopup}
                  onClosePopup={onClose}
                  onWriteTag={onWriteTag}
                />
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
