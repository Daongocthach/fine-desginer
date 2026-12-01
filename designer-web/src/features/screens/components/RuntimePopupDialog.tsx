import { paintToCss } from '@/common/utils/color-paint.utils'
import { ScreenEventRunner } from '@/features/project-code/components/HandlerEventRunner'
import type { EventHandler } from '@/features/event-handlers/types'
import {
  screenBackground,
  screenThemeOf,
  type ProjectScreenDefaults,
} from '@/features/screens/utils/screen-theme.utils'
import { useProject } from '@/features/projects/hooks'
import { remapTagIds, type PopupTagMap } from '@/features/widgets/utils/popup-params.utils'
import { projectThemeVars } from '@/features/widgets/utils/hmi-theme.utils'
import { X } from 'lucide-react'
import { useMemo } from 'react'
import { Button } from '@/common/components/ui/button'
import { useTranslation } from 'react-i18next'
import type { ProjectGlossaryTerm, ProjectLanguage, WidgetTranslation } from '@/features/projects/types'
import { useScreen } from '@/features/screens/hooks'
import { RuntimeWidgetCanvas } from '@/features/widgets/components/RuntimeWidgetCanvas'
import { useScreenWidgets } from '@/features/widgets/hooks'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Dialog, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { applyGlossaryToWidgets, localizeWidgets } from '@/features/projects/utils'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget, TagWriter } from '@/features/widgets/types'
import { getErrorMessage } from '@/services/api'
import type { Screen } from '../types'

const NO_GLOSSARY: ProjectGlossaryTerm[] = []

interface RuntimePopupDialogProps {
  handlers?: readonly EventHandler[]
  stack: string[]
  tagMaps: Readonly<Record<string, PopupTagMap | undefined>>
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

/** All visible screen dialogs, innermost last. Coordinates are in the owning screen stage. */
export function RuntimePopupDialog(props: RuntimePopupDialogProps) {
  return props.stack.map((id, index) => (
    <PopupScreenLayer
      {...props}
      key={id}
      popupScreenId={id}
      tagMap={props.tagMaps[id]}
      layer={index}
      active={index === props.stack.length - 1}
    />
  ))
}

function PopupScreenLayer({
  popupScreenId,
  layer,
  handlers,
  active,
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
}: RuntimePopupDialogProps & { layer: number; active: boolean }) {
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
  const popupHandlers = useMemo(
    () =>
      remapTagIds(
        (handlers ?? []).filter((handler) => handler.screenId === popupScreenId),
        tagMap,
      ),
    [handlers, popupScreenId, tagMap],
  )
  const error = screenQuery.error ?? widgetsQuery.error
  const invalidPopup = screen && (screen.projectId !== projectId || (screen.type as string) !== 'POPUP')

  const popup = screen?.config?.popup
  const position = popup?.position
  const atPoint = position && position !== 'center'
  const zIndex = 10000 + layer * 2
  return (
    <Dialog open modal={active} onOpenChange={(open) => !open && active && onClose()}>
      <div
        aria-hidden="true"
        onClick={active && popup?.closeOnBackdrop !== false ? onClose : undefined}
        data-popup-backdrop={popupScreenId}
        className="absolute inset-0"
        style={{
          zIndex,
          pointerEvents: active ? 'auto' : 'none',
          background: popup?.backdropColor ?? 'rgba(15, 23, 42, 0.55)',
        }}
      />
      <DialogPrimitive.Content
        className="absolute w-auto border-0 bg-transparent p-0 outline-none"
        style={{
          zIndex: zIndex + 1,
          left: atPoint ? position.x : '50%',
          top: atPoint ? position.y : '50%',
          transform: atPoint ? undefined : 'translate(-50%, -50%)',
          pointerEvents: active ? 'auto' : 'none',
        }}
        onEscapeKeyDown={(event) => {
          if (!active) event.preventDefault()
        }}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogTitle className="sr-only">{popup?.title ?? screen?.name ?? t('runtime.popup.description')}</DialogTitle>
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
              ...projectThemeVars(screenDefaults?.hmiTheme, screenThemeOf(screen.config, screenDefaults)),
              width: screen.width,
              height: screen.height,
              ...paintToCss(screenBackground(screen, screenDefaults), 'background'),
            }}
          >
            {/* The popup shares the script host of the screen that opened it: its scripts reach
                the popup widgets by name, and the popup's own screen events run in that host. */}
            {popupHandlers.length > 0 && (
              <ScreenEventRunner
                key={screen.id}
                projectId={projectId}
                handlers={popupHandlers}
                screenName={screen.name}
                values={values}
                onNavigate={onNavigate}
                onOpenPopup={onOpenPopup}
                onClosePopup={onClose}
                onWriteTag={onWriteTag}
              />
            )}
            {/* The canvas also draws repeaters and embedded screens of the popup screen. */}
            <RuntimeWidgetCanvas
              widgets={widgets}
              width={screen.width}
              height={screen.height}
              projectId={projectId}
              locale={locale}
              projectLanguages={languages}
              values={values}
              onLocaleChange={onLocaleChange}
              onNavigate={onNavigate}
              onOpenPopup={onOpenPopup}
              onClosePopup={onClose}
              onWriteTag={onWriteTag}
            />
            {popup?.title && (
              <header
                className="absolute inset-x-0 top-0 flex h-10 items-center justify-between gap-3 border-b border-border px-3 text-foreground"
                style={{ zIndex: 100000 }}
              >
                <strong className="truncate text-sm font-semibold">{popup.title}</strong>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('widgets.closePopup')}
                  disabled={!active}
                  onClick={onClose}
                >
                  <X size={14} />
                </Button>
              </header>
            )}
          </div>
        )}
      </DialogPrimitive.Content>
    </Dialog>
  )
}
