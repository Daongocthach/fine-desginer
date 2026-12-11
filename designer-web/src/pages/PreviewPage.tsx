import { remapTagIds } from '@/features/widgets/utils/popup-params.utils'
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Terminal } from 'lucide-react'
import { paths } from '@/constants/routes'
import { Toggle } from '@/common/components/ui/toggle'
import { useEventHandlers } from '@/features/event-handlers/hooks'
import { MonitoringSourceContext, PREVIEW_MONITORING_SOURCE } from '@/features/monitoring/hooks/useMonitoring'
import { ScriptConsolePanel } from '@/features/project-code/components/ScriptConsolePanel'
import { ScriptRuntime, type ScriptWriters } from '@/features/project-code/components/ScriptRuntime'
import { scriptTextResolver } from '@/features/project-code/script-host/script-texts'
import { callProjectHttpApi, fetchProjectHttp, type ScriptFetchOptions } from '@/features/project-code/services'
import type { ScriptHostController } from '@/features/project-code/script-host/script-host'
import { useProject, useProjectGlossary, useProjectLanguages, useProjectTranslations } from '@/features/projects/hooks'
import type { ProjectGlossaryTerm, ProjectLanguage, WidgetTranslation } from '@/features/projects/types'
import { applyGlossaryToWidgets, localizeWidgets, resolveConfiguredLocale } from '@/features/projects/utils'
import { RuntimeActionsProvider } from '@/features/runtime/components/RuntimeActionsProvider'
import { ProjectDesignProvider } from '@/features/widgets/components/ProjectDesignProvider'
import { useRuntimeDataTableSource } from '@/features/runtime/hooks/useRuntimeData'
import { RuntimeLiveStatus } from '@/features/runtime/components/RuntimeLiveStatus'
import { ScaledStage } from '@/features/runtime/components/ScaledStage'
import { composeMasterWidgets, masterScreenIdOf, resolveScaleMode } from '@/features/runtime/utils/runtime-stage.utils'
import { RuntimePopupDialog } from '@/features/screens/components/RuntimePopupDialog'
import { useProjectScreens, useScreen } from '@/features/screens/hooks'
import { usePreviewEmbeddedScreens } from '@/features/screens/hooks/usePreviewEmbeddedScreens'
import { previewLogin } from '@/features/runtime/services/runtime.service'
import { screenBackground, screenThemeOf } from '@/features/screens/utils/screen-theme.utils'
import { useTagValues, useTagWriter } from '@/features/tags/hooks'
import { writeTagValue } from '@/features/tags/services/tag.service'
import type { TagValueSnapshot } from '@/features/tags/types'
import { readProjectVariable, useDesignerVariableWriter, VariableWriterContext } from '@/features/variables'
import { useProjectSessionVariables, useSessionVariables } from '@/features/variables/hooks/useSessionVariables'
import {
  DataTableSourceContext,
  HttpTableSourceContext,
  PREVIEW_HTTP_TABLE_SOURCE,
  DESIGNER_TAG_LIST_DATA,
  TagListTableContext,
  useScreenWidgets,
  WidgetSampleModeContext,
  WidgetViewerContext,
} from '@/features/widgets/hooks'
import { RuntimeWidgetCanvas } from '@/features/widgets/components/RuntimeWidgetCanvas'
import { WidgetWriteGuardProvider } from '@/features/widgets/components/WidgetWriteGuardProvider'
import { usePopupStack } from '@/features/widgets/hooks/usePopupStack'
import type { DesignerWidget, TagListTableData, TagWriteValue } from '@/features/widgets/types'
import { boundTagIds } from '@/features/widgets/utils/binding-values.utils'
import { handlerTagIds } from '@/features/widgets/utils/event-actions.utils'
import { usePopupScreenWidgets } from '@/features/screens/hooks/usePopupScreenWidgets'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { getErrorMessage } from '@/services/api'

const NO_VALUES: TagValueSnapshot = {}
const NO_WIDGETS: DesignerWidget[] = []
const NO_LANGUAGES: ProjectLanguage[] = []
const NO_TRANSLATIONS: WidgetTranslation[] = []
const NO_GLOSSARY: ProjectGlossaryTerm[] = []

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
  // Draft project settings: the screen theme and background follow them.
  const screenDefaults = useProject(screen?.projectId).data
  // The preview reads tags as the designer, which always simulates.
  const previewDesign = useMemo(() => screenDefaults && { ...screenDefaults, runtimeSimulation: true }, [screenDefaults])
  const languagesQuery = useProjectLanguages(screen?.projectId)
  const translationsQuery = useProjectTranslations(screen?.projectId)
  const glossaryQuery = useProjectGlossary(screen?.projectId)
  const screensQuery = useProjectScreens(screen?.projectId)
  const screens = screensQuery.data
  const screenWidgets = widgetsQuery.data ?? NO_WIDGETS
  // The master (frame) screen's widgets are drawn below the screen's own.
  const masterScreenId = masterScreenIdOf(screen?.config, screenId)
  const masterWidgetsQuery = useScreenWidgets(masterScreenId)
  const masterWidgets = masterScreenId ? (masterWidgetsQuery.data ?? NO_WIDGETS) : NO_WIDGETS

  const canonicalWidgets = useMemo(
    () => composeMasterWidgets(screenWidgets, masterWidgets),
    [masterWidgets, screenWidgets],
  )
  const scaleMode = resolveScaleMode(searchParams.get('scale'), screen?.config?.scaleMode)
  const languages = languagesQuery.data ?? NO_LANGUAGES
  const translations = translationsQuery.data ?? NO_TRANSLATIONS
  const glossary = glossaryQuery.data ?? NO_GLOSSARY
  const defaultLocale = languages.find((language) => language.isDefault)?.locale ?? languages[0]?.locale
  const previewLocale = resolveConfiguredLocale(languages, [searchParams.get('lang'), defaultLocale])
  const resolveScriptText = useMemo(
    () => scriptTextResolver(glossary, previewLocale, defaultLocale),
    [glossary, previewLocale, defaultLocale],
  )
  const widgets = useMemo(
    () =>
      previewLocale && defaultLocale
        ? applyGlossaryToWidgets(
            localizeWidgets(canonicalWidgets, translations, previewLocale, defaultLocale),
            glossary,
            previewLocale,
            defaultLocale,
          )
        : canonicalWidgets,
    [canonicalWidgets, defaultLocale, glossary, previewLocale, translations],
  )
  const error =
    screenQuery.error ?? widgetsQuery.error ?? languagesQuery.error ?? translationsQuery.error ?? glossaryQuery.error
  const popups = usePopupStack(screenId ?? '')
  const stageWidgets = widgets
  const liveWidgets = canonicalWidgets
  const popupWidgets = usePopupScreenWidgets(popups.stack, popups.tagMaps)
  // Screens shown by SCREEN_CONTAINER widgets, read with the same keys as the runtime's snapshot lookup.
  const embedded = usePreviewEmbeddedScreens({
    screenId,
    widgets: liveWidgets,
    screens,
    screenDefaults,
    locale: previewLocale,
    defaultLocale,
    translations,
    glossary,
  })
  const handlersQuery = useEventHandlers(screen?.projectId)
  const activeHandlers = useMemo(
    () => (handlersQuery.data ?? []).filter((handler) => handler.screenId === screenId),
    [handlersQuery.data, screenId],
  )
  // Session variables keep their values in this preview tab; their tags are not requested from the server.
  const session = useSessionVariables(useProjectSessionVariables(screen?.projectId))
  const visibleTagIds = useMemo(
    () =>
      [
        ...new Set([
          ...boundTagIds(liveWidgets, popupWidgets),
          ...handlerTagIds(activeHandlers),
          ...popups.stack.flatMap((id) =>
            handlerTagIds(
              remapTagIds(
                (handlersQuery.data ?? []).filter((handler) => handler.screenId === id),
                popups.tagMaps[id],
              ),
            ),
          ),
          ...embedded.tagIds,
        ]),
      ]
        .filter((id) => !session.tagIds.has(id))
        .sort(),
    [
      activeHandlers,
      popups.stack,
      popups.tagMaps,
      handlersQuery.data,
      embedded.tagIds,
      liveWidgets,
      popupWidgets,
      session.tagIds,
    ],
  )
  const serverWriteTag = useTagWriter(screen?.projectId, 'designer')
  const writeTag = useMemo(() => session.wrapTagWriter(serverWriteTag), [serverWriteTag, session])
  // Scripts write internal variables with the designer connection, like tag writes.
  const serverWriteVariable = useDesignerVariableWriter(screen?.projectId, 'designer')
  const writeVariable = useMemo(() => session.wrapVariableWriter(serverWriteVariable), [serverWriteVariable, session])
  const previewProjectId = screen?.projectId
  // DATA_TABLE rows come from the project's runtime DB (the active release), like the runtime.
  const dataTableSource = useRuntimeDataTableSource(previewProjectId ?? '')
  const callApi = useCallback(
    (name: string, vars?: Record<string, unknown>) => callProjectHttpApi(previewProjectId ?? '', name, vars),
    [previewProjectId],
  )
  const fetchHttp = useCallback(
    (url: string, options?: ScriptFetchOptions) => fetchProjectHttp(previewProjectId ?? '', url, options),
    [previewProjectId],
  )
  // Scripts write with the designer connection; failures reject with the server error.
  const scriptWriters = useMemo<ScriptWriters | null>(
    () =>
      previewProjectId
        ? {
            writeTag: async (tagId, value) => {
              await writeTagValue(previewProjectId, { tagId, value: value as TagWriteValue, consumer: 'designer' })
            },
            getVar: async (name) => (await readProjectVariable(previewProjectId, { name, consumer: 'designer' })).value,
            setVar: serverWriteVariable,
            login: async (username, password) => {
              try {
                const res = await previewLogin(previewProjectId, { username, password })
                return res.ok ? res.user : null
              } catch {
                return null
              }
            },
          }
        : null,
    [previewProjectId, serverWriteVariable],
  )
  const scopedScriptWriters = useMemo(() => session.wrapScriptWriters(scriptWriters), [scriptWriters, session])
  const [consoleOpen, setConsoleOpen] = useState(false)
  const [screenHost, setScreenHost] = useState<ScriptHostController | null>(null)
  const tagValuesQuery = useTagValues(screen?.projectId, {
    mode: 'live',
    enabled: true,
    consumer: 'designer',
    tagIds: visibleTagIds,
  })
  const serverValues = tagValuesQuery.data?.values ?? NO_VALUES
  const tagValues = useMemo(() => session.mergeValues(serverValues), [serverValues, session])
  const { clear: clearPopups } = popups

  // Stable callbacks, so memoized widgets are not re-rendered by every poll.
  const navigateToScreen = useCallback(
    (target: string) => {
      clearPopups()
      const matched = screens?.find((s) => s.id === target || s.name === target)
      const targetScreenId = matched ? matched.id : target
      navigate(`${paths.preview(targetScreenId)}${previewLocale ? `?lang=${encodeURIComponent(previewLocale)}` : ''}`)
    },
    [clearPopups, navigate, previewLocale, screens],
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
      role: null,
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
  if (!screen || languagesQuery.isLoading || translationsQuery.isLoading || glossaryQuery.isLoading)
    return (
      <main role="status" className="grid h-screen place-items-center bg-background text-muted-foreground">
        {t('preview.loading')}
      </main>
    )

  return (
    <ProjectDesignProvider project={previewDesign}>
      <TagListTableContext.Provider value={PREVIEW_TAG_LIST_DATA}>
        <DataTableSourceContext.Provider value={dataTableSource}>
          <HttpTableSourceContext.Provider value={PREVIEW_HTTP_TABLE_SOURCE}>
            <MonitoringSourceContext.Provider value={PREVIEW_MONITORING_SOURCE}>
              <WidgetWriteGuardProvider>
                <VariableWriterContext.Provider value={writeVariable}>
                  <WidgetViewerContext.Provider value={viewerContextValue}>
                    <WidgetSampleModeContext.Provider value={isDemo}>
                      <RuntimeActionsProvider
                        projectId={screen.projectId}
                        stale={stale}
                        languages={languages}
                        onSetLanguage={changeLocale}
                      >
                        <ScriptRuntime
                          resolveText={resolveScriptText}
                          projectId={screen.projectId}
                          screen={{ id: screen.id, name: screen.name }}
                          handlers={activeHandlers}
                          writers={scopedScriptWriters}
                          values={tagValues}
                          onNavigate={navigateToScreen}
                          onOpenPopup={popups.open}
                          onClosePopup={popups.close}
                          onWriteTag={writeTag}
                          callApi={callApi}
                          fetchHttp={fetchHttp}
                          showErrors={!consoleOpen}
                          onScreenHost={setScreenHost}
                        >
                          <main className="h-screen h-dvh max-h-dvh overflow-hidden bg-black text-foreground">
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
                                className="pointer-events-none fixed bottom-2 left-1/2 z-50 -translate-x-1/2 rounded-md border border-warning/40 bg-card/95 px-3 py-1 text-xs font-medium text-warning shadow"
                              >
                                {t('preview.sampleNotice', 'Đang hiển thị dữ liệu mẫu — không phải dữ liệu thực')}
                              </div>
                            )}
                            <ScaledStage
                              width={screen.width}
                              height={screen.height}
                              background={screenBackground(screen, screenDefaults)}
                              theme={screenThemeOf(screen.config, screenDefaults)}
                              mode={scaleMode}
                            >
                              <RuntimeWidgetCanvas
                                widgets={stageWidgets}
                                screenId={screen.id}
                                width={screen.width}
                                height={screen.height}
                                projectId={screen.projectId}
                                locale={previewLocale}
                                projectLanguages={languages}
                                values={tagValues}

                                onLocaleChange={changeLocale}
                                onNavigate={navigateToScreen}
                                onOpenPopup={popups.open}
                                onClosePopup={popups.close}
                                onWriteTag={writeTag}
                                getScreenWidgets={embedded.getScreenWidgets}
                                getScreenInfo={embedded.getScreenInfo}
                              />
                              {
                                <RuntimePopupDialog
                                  stack={popups.stack}
                                  handlers={handlersQuery.data}
                                  tagMaps={popups.tagMaps}
                                  projectId={screen.projectId}
                                  locale={previewLocale}
                                  languages={languages}
                                  translations={translations}
                                  glossary={glossary}
                                  values={tagValues}
                                  onLocaleChange={changeLocale}
                                  onNavigate={navigateToScreen}
                                  onOpenPopup={popups.open}
                                  onClose={popups.close}
                                  onWriteTag={writeTag}
                                />
                              }
                            </ScaledStage>
                            <div className="fixed bottom-2 right-2 z-50 flex flex-col items-end gap-2">
                              {consoleOpen && (
                                <ScriptConsolePanel
                                  hosts={[screenHost]}
                                  className="h-64 w-[min(720px,calc(100vw-1rem))] rounded-xl border shadow-xl"
                                />
                              )}
                              <Toggle
                                type="button"
                                size="sm"
                                variant="outline"
                                className="gap-1.5 shadow"
                                pressed={consoleOpen}
                                onPressedChange={setConsoleOpen}
                              >
                                <Terminal size={14} aria-hidden="true" />
                                {t('scripts.console.toggle')}
                              </Toggle>
                            </div>
                          </main>
                        </ScriptRuntime>
                      </RuntimeActionsProvider>
                    </WidgetSampleModeContext.Provider>
                  </WidgetViewerContext.Provider>
                </VariableWriterContext.Provider>
              </WidgetWriteGuardProvider>
            </MonitoringSourceContext.Provider>
          </HttpTableSourceContext.Provider>
        </DataTableSourceContext.Provider>
      </TagListTableContext.Provider>
    </ProjectDesignProvider>
  )
}
