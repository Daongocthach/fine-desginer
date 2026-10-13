import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { paths } from '@/constants/routes'
import { useProjectLanguages, useProjectTranslations } from '@/features/projects/hooks'
import type { ProjectLanguage, WidgetTranslation } from '@/features/projects/types'
import { localizeWidgets, resolveConfiguredLocale } from '@/features/projects/utils'
import { RuntimePopupDialog } from '@/features/screens/components/RuntimePopupDialog'
import { useScreen } from '@/features/screens/hooks'
import { useTagValues, useTagWriter } from '@/features/tags/hooks'
import { useDesignerVariableWriter, VariableWriterContext } from '@/features/variables'
import type { TagValueSnapshot } from '@/features/tags/types'
import { RuntimeLiveStatus } from '@/features/runtime/components/RuntimeLiveStatus'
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

/**
 * Runs the last saved design of a screen with live values, in a chosen project language (`?lang=`).
 * Laid out exactly like the runtime: no header, canvas at the top-left on black.
 */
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
  // Scripts write internal variables with the designer connection, like tag writes.
  const writeVariable = useDesignerVariableWriter(screen?.projectId, 'designer')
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
  // Sample data stays available through `?demo=1`; the page itself has no chrome, like the runtime.
  const isDemo = searchParams.get('demo') === '1'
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
          <VariableWriterContext.Provider value={writeVariable}>
            <WidgetViewerContext.Provider value={viewerContextValue}>
              <WidgetSampleModeContext.Provider value={isDemo}>
                <LiveDataStaleProvider stale={stale}>
                  <main className="h-screen h-dvh max-h-dvh overflow-auto bg-black text-foreground">
                    <RuntimeLiveStatus
                      showBadge={false}
                      values={tagValues}
                      error={tagValuesQuery.error}
                      partialErrors={tagValuesQuery.data?.errors ?? []}
                      fetching={tagValuesQuery.isFetching}
                      updatedAt={tagValuesQuery.dataUpdatedAt}
                      onStaleChange={setStale}
                    />
                    {isDemo && (
                      <div
                        role="status"
                        className="pointer-events-none fixed bottom-2 left-1/2 z-50 -translate-x-1/2 rounded-md border border-amber-500/40 bg-amber-50/95 px-3 py-1 text-xs font-medium text-amber-800 shadow dark:bg-amber-950/90 dark:text-amber-200"
                      >
                        {t('preview.sampleNotice', 'Đang hiển thị dữ liệu mẫu — không phải dữ liệu thực')}
                      </div>
                    )}
                    <section className="min-h-full min-w-full">
                      <div
                        className="relative shrink-0 origin-top-left overflow-hidden"
                        style={{
                          width: screen.width,
                          height: screen.height,
                          backgroundColor: screen.background || '#ffffff',
                        }}
                      >
                        <RuntimeWidgetCanvas
                          widgets={widgets}
                          screenId={screen.id}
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
          </VariableWriterContext.Provider>
        </WidgetWriteGuardProvider>
      </DataTableSourceContext.Provider>
    </TagListTableContext.Provider>
  )
}
