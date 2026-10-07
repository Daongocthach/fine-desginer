import { useCallback, useMemo, useState } from 'react'
import { ArrowLeft, Maximize2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '@/common/components/ui/button'
import { paths } from '@/constants/routes'
import { useProjectLanguages, useProjectTranslations } from '@/features/projects/hooks'
import type { ProjectLanguage, WidgetTranslation } from '@/features/projects/types'
import { localizeWidgets, resolveConfiguredLocale } from '@/features/projects/utils'
import { RuntimePopupDialog } from '@/features/screens/components/RuntimePopupDialog'
import { useScreen } from '@/features/screens/hooks'
import { useTagValues, useTagWriter } from '@/features/tags/hooks'
import type { TagValueSnapshot } from '@/features/tags/types'
import { LiveDataStatusBadge } from '@/features/widgets/components/LiveDataStatusBadge'
import { RuntimeWidgetCanvas } from '@/features/widgets/components/RuntimeWidgetCanvas'
import { WidgetWriteGuardProvider } from '@/features/widgets/components/WidgetWriteGuardProvider'
import { LiveDataStaleProvider } from '@/features/widgets/hooks/useLiveDataStale'
import { usePopupStack } from '@/features/widgets/hooks/usePopupStack'
import {
  DataTableSourceContext,
  DESIGNER_TAG_LIST_DATA,
  PREVIEW_DATA_TABLE_SOURCE,
  TagListTableContext,
  useScreenWidgets,
} from '@/features/widgets/hooks'
import type { DesignerWidget, TagListTableData } from '@/features/widgets/types'
import { boundTagIds } from '@/features/widgets/utils/binding-values.utils'
import { isPopupWidget } from '@/features/widgets/utils/widget-model.utils'
import { getErrorMessage } from '@/services/api'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { WidgetSampleModeContext, WidgetViewerContext } from '@/features/widgets/hooks'

const NO_VALUES: TagValueSnapshot = {}
const NO_WIDGETS: DesignerWidget[] = []
const NO_LANGUAGES: ProjectLanguage[] = []
const NO_TRANSLATIONS: WidgetTranslation[] = []
/** Tag list tables of the saved design: project tag pages with live values. */
const PREVIEW_TAG_LIST_DATA: TagListTableData = {
  ...DESIGNER_TAG_LIST_DATA,
  key: 'preview',
  live: { enabled: true, consumer: 'designer' },
}

/** Runs the last saved design of a screen with live values, in a chosen project language (`?lang=`). */
export default function PreviewPage() {
  const { t } = useTranslation()
  const { screenId } = useParams<{ screenId: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const screenQuery = useScreen(screenId)
  const widgetsQuery = useScreenWidgets(screenId)
  const screen = screenQuery.data
  const languagesQuery = useProjectLanguages(screen?.projectId)
  const translationsQuery = useProjectTranslations(screen?.projectId)
  const canonicalWidgets = widgetsQuery.data ?? NO_WIDGETS
  const languages = languagesQuery.data ?? NO_LANGUAGES
  const translations = translationsQuery.data ?? NO_TRANSLATIONS
  const defaultLocale = languages.find((language) => language.isDefault)?.locale ?? languages[0]?.locale
  const previewLocale = resolveConfiguredLocale(languages, [searchParams.get('lang'), defaultLocale])
  const widgets = useMemo(
    () =>
      previewLocale && defaultLocale
        ? localizeWidgets(canonicalWidgets, translations, previewLocale, defaultLocale)
        : canonicalWidgets,
    [canonicalWidgets, defaultLocale, previewLocale, translations],
  )
  const error = screenQuery.error ?? widgetsQuery.error ?? languagesQuery.error ?? translationsQuery.error
  const popups = usePopupStack(screenId ?? '')
  const activePopupIsWidget = widgets.some((widget) => widget.id === popups.activeId && isPopupWidget(widget))
  // Same query as RuntimePopupDialog, so the popup screen's widgets are fetched once.
  const popupWidgetsQuery = useScreenWidgets(activePopupIsWidget ? undefined : popups.activeId)
  const visibleTagIds = useMemo(
    () => boundTagIds(canonicalWidgets, activePopupIsWidget ? undefined : popupWidgetsQuery.data),
    [activePopupIsWidget, canonicalWidgets, popupWidgetsQuery.data],
  )
  const writeTag = useTagWriter(screen?.projectId, 'designer')
  const tagValuesQuery = useTagValues(screen?.projectId, {
    mode: 'live',
    enabled: true,
    consumer: 'designer',
    tagIds: visibleTagIds,
  })
  const tagValues = tagValuesQuery.data?.values ?? NO_VALUES
  const { clear: clearPopups } = popups

  // Stable callbacks, so memoized widgets are not re-rendered by every poll.
  const navigateToScreen = useCallback(
    (targetScreenId: string) => {
      clearPopups()
      navigate(`${paths.preview(targetScreenId)}${previewLocale ? `?lang=${encodeURIComponent(previewLocale)}` : ''}`)
    },
    [clearPopups, navigate, previewLocale],
  )
  const changeLocale = useCallback(
    (locale: string) => {
      const next = new URLSearchParams(searchParams)
      next.set('lang', locale)
      setSearchParams(next)
    },
    [searchParams, setSearchParams],
  )

  const currentUser = useAuthStore(selectCurrentUser)
  const isDemo = searchParams.get('demo') === '1'
  const toggleDemo = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (isDemo) next.delete('demo')
      else next.set('demo', '1')
      return next
    })
  }

  const viewerContextValue = useMemo(
    () => ({
      name: currentUser?.displayName || currentUser?.username || null,
    }),
    [currentUser],
  )

  const [stale, setStale] = useState(false)

  if (error)
    return (
      <main role="alert" className="grid h-screen place-items-center bg-background text-destructive">
        {getErrorMessage(error, t('preview.loadError'))}
      </main>
    )
  if (!screen || languagesQuery.isLoading || translationsQuery.isLoading)
    return (
      <main role="status" className="grid h-screen place-items-center bg-background text-muted-foreground">
        {t('preview.loading')}
      </main>
    )

  return (
    <TagListTableContext.Provider value={PREVIEW_TAG_LIST_DATA}>
      <DataTableSourceContext.Provider value={PREVIEW_DATA_TABLE_SOURCE}>
        <WidgetWriteGuardProvider>
          <WidgetViewerContext.Provider value={viewerContextValue}>
            <WidgetSampleModeContext.Provider value={isDemo}>
              <LiveDataStaleProvider stale={stale}>
                <main className="flex h-screen h-dvh max-h-dvh flex-col overflow-hidden bg-background text-foreground">
                  <header className="flex h-[calc(3rem+env(safe-area-inset-top,0px))] shrink-0 items-center gap-3 border-b border-border bg-card px-4 pt-[env(safe-area-inset-top,0px)] text-card-foreground">
                    <Button
                      asChild
                      variant="ghost"
                      size="icon"
                      aria-label={t('preview.backToDesigner')}
                      title={t('preview.backToDesigner')}
                    >
                      <Link to={paths.designer(screen.id)}>
                        <ArrowLeft size={18} />
                      </Link>
                    </Button>
                    <div className="min-w-0 flex-1">
                      <h1 className="truncate text-sm font-bold text-foreground">{screen.name}</h1>
                      <span className="text-[11px] text-muted-foreground">{t('preview.savedDesign')}</span>
                    </div>
                    <Button
                      type="button"
                      variant={isDemo ? 'default' : 'outline'}
                      size="sm"
                      onClick={toggleDemo}
                      className="h-8 text-xs font-medium"
                      aria-pressed={isDemo}
                    >
                      {t('preview.sampleDataToggle', 'Dữ liệu mẫu')}
                    </Button>
                    <LiveDataStatusBadge
                      values={tagValues}
                      error={tagValuesQuery.error}
                      partialErrors={tagValuesQuery.data?.errors ?? []}
                      fetching={tagValuesQuery.isFetching}
                      updatedAt={tagValuesQuery.dataUpdatedAt}
                      onStaleChange={setStale}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('preview.fullscreen')}
                      title={t('preview.fullscreen')}
                      onClick={() => void document.documentElement.requestFullscreen?.()}
                    >
                      <Maximize2 size={17} />
                    </Button>
                  </header>
                  {isDemo && (
                    <div
                      role="status"
                      className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-b border-amber-500/30 px-4 py-1.5 text-center text-xs font-medium"
                    >
                      {t('preview.sampleNotice', 'Đang hiển thị dữ liệu mẫu — không phải dữ liệu thực')}
                    </div>
                  )}
                  <section className="flex-1 overflow-auto p-6 pb-[max(1.5rem,calc(1.5rem+env(safe-area-inset-bottom,0px)))]">
                    <div className="flex min-h-full min-w-full items-center justify-center">
                      <div
                        className="relative shrink-0 overflow-hidden border border-border shadow-2xl"
                        style={{
                          width: screen.width,
                          height: screen.height,
                          backgroundColor: screen.background || '#ffffff',
                        }}
                      >
                        <RuntimeWidgetCanvas
                          widgets={widgets}
                          width={screen.width}
                          height={screen.height}
                          projectId={screen.projectId}
                          locale={previewLocale}
                          projectLanguages={languages}
                          values={tagValues}
                          popupStack={popups.stack}
                          onLocaleChange={changeLocale}
                          onNavigate={navigateToScreen}
                          onOpenPopup={popups.open}
                          onClosePopup={popups.close}
                          onWriteTag={writeTag}
                        />
                      </div>
                    </div>
                  </section>
                  {!activePopupIsWidget && (
                    <RuntimePopupDialog
                      popupScreenId={popups.activeId}
                      projectId={screen.projectId}
                      locale={previewLocale}
                      languages={languages}
                      translations={translations}
                      values={tagValues}
                      onLocaleChange={changeLocale}
                      onNavigate={navigateToScreen}
                      onOpenPopup={popups.open}
                      onClose={popups.close}
                      onWriteTag={writeTag}
                    />
                  )}
                </main>
              </LiveDataStaleProvider>
            </WidgetSampleModeContext.Provider>
          </WidgetViewerContext.Provider>
        </WidgetWriteGuardProvider>
      </DataTableSourceContext.Provider>
    </TagListTableContext.Provider>
  )
}
