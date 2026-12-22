import { remapTagIds } from '@/features/widgets/utils/popup-params.utils'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { RefreshCw } from 'lucide-react'
import { Alert } from '@/common/components/ui/alert'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import {
  createRuntimeScreenPath,
  RuntimeScreenPathContext,
  useRuntimeScreenPath,
  type RuntimeScreenPathBuilder,
} from '../utils/runtime-navigation.utils'
import { MonitoringSourceContext, runtimeMonitoringSource } from '@/features/monitoring/hooks/useMonitoring'
import { ScriptRuntime, type ScriptWriters } from '@/features/project-code/components/ScriptRuntime'
import { scriptTextResolver } from '@/features/project-code/script-host/script-texts'
import { callRuntimeHttpApi, fetchRuntimeHttp, type ScriptFetchOptions } from '@/features/project-code/services'
import { RuntimeCodeContext } from '@/features/project-code/hooks/useRuntimeCodeAssets'
import type { ProjectGlossaryTerm, ProjectLanguage, WidgetTranslation } from '@/features/projects/types'
import { applyGlossaryToWidgets, localizeWidgets, resolveConfiguredLocale } from '@/features/projects/utils'
import { RuntimePopupDialog } from '@/features/screens/components/RuntimePopupDialog'
import { ProjectDesignProvider } from '@/features/widgets/components/ProjectDesignProvider'
import { screenBackground, screenThemeOf } from '@/features/screens/utils/screen-theme.utils'
import { useTagValues } from '@/features/tags/hooks'
import type { TagValueSnapshot } from '@/features/tags/types'
import {
  readRuntimeVariable,
  VariableWriterContext,
  writeRuntimeVariable,
  type VariableWriter,
} from '@/features/variables'
import { RuntimeWidgetCanvas } from '@/features/widgets/components/RuntimeWidgetCanvas'
import { WidgetWriteGuardProvider } from '@/features/widgets/components/WidgetWriteGuardProvider'
import { DataTableSourceContext } from '@/features/widgets/hooks/useDataTableRows'
import { usePopupStack } from '@/features/widgets/hooks/usePopupStack'
import { TagListTableContext } from '@/features/widgets/hooks/useTagListTable'
import { WidgetViewerContext } from '@/features/widgets/hooks'
import type { DesignerWidget, TagWriteValue } from '@/features/widgets/types'
import { boundTagIds } from '@/features/widgets/utils/binding-values.utils'
import { handlerTagIds } from '@/features/widgets/utils/event-actions.utils'
import { usePopupScreenWidgets } from '@/features/screens/hooks/usePopupScreenWidgets'
import type { EventHandler } from '@/features/event-handlers/types'
import { runtimeLogin } from '../services/runtime.service'
import { getErrorMessage } from '@/services/api'
import { storage, STORAGE_KEYS } from '@/utils/storage'
import {
  RUNTIME_TAG_SOURCE,
  useRuntimeDataTableSource,
  useRuntimePublication,
  useRuntimeState,
  useRuntimeTagListData,
  useRuntimeTagWriter,
} from '../hooks/useRuntimeData'
import { useRuntimeReleaseReload } from '../hooks/useRuntimeReleaseReload'
import { useRuntimeEmbeddedScreens } from '../hooks/useRuntimeEmbeddedScreens'
import { useSessionVariables } from '@/features/variables/hooks/useSessionVariables'
import { writeRuntimeTagValue } from '../services/runtime.service'
import { hasNewerRelease, isReleaseOutdated, readRuntimeBuildMeta } from '../utils/runtime-release.utils'
import { composeMasterWidgets, masterScreenIdOf, resolveScaleMode } from '../utils/runtime-stage.utils'
import { RuntimeActionsProvider } from './RuntimeActionsProvider'
import { RuntimeLiveStatus } from './RuntimeLiveStatus'
import { ScaledStage } from './ScaledStage'

const NO_VALUES: TagValueSnapshot = {}
const NO_WIDGETS: DesignerWidget[] = []
const NO_LANGUAGES: ProjectLanguage[] = []
const NO_TRANSLATIONS: WidgetTranslation[] = []
const NO_GLOSSARY: ProjectGlossaryTerm[] = []
const NO_HANDLERS: EventHandler[] = []

const VIEWER_CONTEXT_VALUE = { name: null, role: null }

function RuntimeMessage({
  tone = 'muted',
  children,
  action,
}: {
  tone?: 'muted' | 'error'
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <main
      role={tone === 'error' ? 'alert' : 'status'}
      className={
        tone === 'error'
          ? 'grid h-screen place-items-center bg-background p-6 text-center text-destructive'
          : 'grid h-screen place-items-center bg-background text-muted-foreground'
      }
    >
      <div className="flex flex-col items-center gap-4">
        <div>{children}</div>
        {action}
      </div>
    </main>
  )
}

function ReloadButton() {
  const { t } = useTranslation()
  return (
    <Button type="button" size="sm" className="gap-2" onClick={() => window.location.reload()}>
      <RefreshCw size={15} aria-hidden="true" />
      {t('runtime.release.reload')}
    </Button>
  )
}

/** Tells the operator that another release is active; the design on screen does not change by itself. */
function RuntimeReleaseNotice() {
  const { t } = useTranslation()
  return (
    <Alert
      variant="warning"
      role="status"
      className="fixed left-1/2 top-3 z-50 flex w-auto max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-xl border-warning/25 px-4 py-2 text-sm shadow-lg"
    >
      <span>{t('runtime.release.newRelease')}</span>
      <ReloadButton />
    </Alert>
  )
}

export interface RuntimeShellProps {
  /**
   * Release the Runtime build belongs to (from its index.html). Without it the
   * tab pins itself to the release it loads first.
   */
  pinnedReleaseId?: string
  /**
   * Whether the shell runs in standalone root mode (served on its own port).
   * In rootMode, route paths are `/` and `/:screenId`, and projectId is read
   * from the runtime build meta instead of URL params.
   */
  rootMode?: boolean
  /** Project ID for rootMode, overriding meta tag if provided (e.g. in tests). */
  defaultProjectId?: string
  /** Custom screen path builder function. */
  runtimeScreenPath?: RuntimeScreenPathBuilder
}

/**
 * Runtime of a published project. Operates without project runtime auth; anyone who
 * opens a published runtime can use it without signing in.
 */
export function RuntimeShell({
  pinnedReleaseId,
  rootMode = false,
  defaultProjectId,
  runtimeScreenPath: customRuntimeScreenPath,
}: RuntimeShellProps) {
  const { t } = useTranslation()
  const params = useParams<{ projectId?: string; screenId?: string }>()
  const contextBuilder = useRuntimeScreenPath()
  const buildScreenPath = useMemo(
    () => customRuntimeScreenPath ?? contextBuilder ?? createRuntimeScreenPath(Boolean(rootMode)),
    [contextBuilder, customRuntimeScreenPath, rootMode],
  )
  const metaProjectId = useMemo(() => {
    if (defaultProjectId) return defaultProjectId
    return typeof document !== 'undefined' ? readRuntimeBuildMeta().projectId : ''
  }, [defaultProjectId])

  const projectId = rootMode ? metaProjectId : params.projectId
  const screenId = params.screenId
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [writeOutdated, setWriteOutdated] = useState(false)

  const projectQuery = useRuntimeState(projectId, { enabled: Boolean(projectId) })
  const publicationQuery = useRuntimePublication(projectId, { enabled: Boolean(projectId), releaseId: pinnedReleaseId })
  const project = projectQuery.data
  const publication = publicationQuery.data

  useRuntimeReleaseReload(
    writeOutdated ||
      hasNewerRelease(project?.activePublicationId, publication?.id ?? pinnedReleaseId) ||
      isReleaseOutdated(publicationQuery.error),
  )

  const snapshot = publication?.snapshot
  const activeScreenId = screenId || snapshot?.project.defaultScreenId || undefined
  const liveEnabled = Boolean(publication && project?.status === 'RUNNING')
  const screen = snapshot?.screens.find((item) => item.id === activeScreenId)

  // The master (frame) screen's widgets are drawn below the screen's own.
  const canonicalWidgets = useMemo(() => {
    if (!activeScreenId || !snapshot) return NO_WIDGETS
    const config = snapshot.screens.find((item) => item.id === activeScreenId)?.config
    const masterScreenId = masterScreenIdOf(config, activeScreenId)
    return composeMasterWidgets(
      snapshot.widgetsByScreen[activeScreenId] || NO_WIDGETS,
      (masterScreenId && snapshot.widgetsByScreen[masterScreenId]) || NO_WIDGETS,
    )
  }, [activeScreenId, snapshot])

  const scaleMode = resolveScaleMode(searchParams.get('scale'), screen?.config?.scaleMode)
  const languages = snapshot?.languages ?? NO_LANGUAGES
  const translations = snapshot?.translations ?? NO_TRANSLATIONS
  const glossary = snapshot?.glossary ?? NO_GLOSSARY
  const defaultLocale = languages.find((language) => language.isDefault)?.locale ?? languages[0]?.locale
  const runtimeLocale = resolveConfiguredLocale(languages, [
    searchParams.get('lang'),
    storage.get(STORAGE_KEYS.runtimeLocale(projectId ?? '')),
    ...(typeof navigator === 'undefined' ? [] : navigator.languages),
  ])

  const resolveScriptText = useMemo(
    () => scriptTextResolver(glossary, runtimeLocale, defaultLocale),
    [glossary, runtimeLocale, defaultLocale],
  )
  const widgets = useMemo(
    () =>
      runtimeLocale && defaultLocale
        ? applyGlossaryToWidgets(
            localizeWidgets(canonicalWidgets, translations, runtimeLocale, defaultLocale),
            glossary,
            runtimeLocale,
            defaultLocale,
          )
        : canonicalWidgets,
    [canonicalWidgets, defaultLocale, glossary, runtimeLocale, translations],
  )

  const popups = usePopupStack(`${projectId ?? ''}:${activeScreenId ?? ''}`)
  const stageWidgets = widgets
  const liveWidgets = canonicalWidgets
  const popupWidgets = usePopupScreenWidgets(popups.stack, popups.tagMaps, snapshot?.widgetsByScreen)
  // Screens shown by SCREEN_CONTAINER widgets: every page's tags stay subscribed, so a page change shows values.
  const embedded = useRuntimeEmbeddedScreens({
    snapshot,
    screenId: activeScreenId,
    widgets: liveWidgets,
    locale: runtimeLocale,
    defaultLocale,
    translations,
    glossary,
  })

  const eventHandlers = snapshot?.eventHandlers ?? NO_HANDLERS
  const activeHandlers = useMemo(
    () => eventHandlers.filter((handler) => handler.screenId === activeScreenId),
    [activeScreenId, eventHandlers],
  )

  const session = useSessionVariables(snapshot?.sessionVariables)
  const visibleTagIds = useMemo(
    () =>
      [
        ...new Set([
          ...boundTagIds(liveWidgets, popupWidgets),
          ...handlerTagIds(activeHandlers),
          ...popups.stack.flatMap((id) =>
            handlerTagIds(
              remapTagIds(
                eventHandlers.filter((handler) => handler.screenId === id),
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
      eventHandlers,
      embedded.tagIds,
      liveWidgets,
      popupWidgets,
      session.tagIds,
    ],
  )

  const markWriteOutdated = useCallback(() => setWriteOutdated(true), [])
  const serverWriteTag = useRuntimeTagWriter(projectId ?? '', publication?.id, markWriteOutdated)
  const writeTag = useMemo(() => session.wrapTagWriter(serverWriteTag), [serverWriteTag, session])
  const shownReleaseId = publication?.id

  const writeVariable = useCallback<VariableWriter>(
    async (name, value) => {
      try {
        await writeRuntimeVariable(projectId ?? '', { name, value }, shownReleaseId)
      } catch (error) {
        if (isReleaseOutdated(error)) markWriteOutdated()
        throw error
      }
    },
    [markWriteOutdated, projectId, shownReleaseId],
  )

  const scopedVariableWriter = useMemo(() => session.wrapVariableWriter(writeVariable), [session, writeVariable])

  const callApi = useCallback(
    (name: string, vars?: Record<string, unknown>) => callRuntimeHttpApi(projectId ?? '', name, vars),
    [projectId],
  )
  const fetchHttp = useCallback(
    (url: string, options?: ScriptFetchOptions) => fetchRuntimeHttp(projectId ?? '', url, options),
    [projectId],
  )

  const scriptWriters = useMemo<ScriptWriters>(
    () => ({
      writeTag: async (tagId, value) => {
        try {
          await writeRuntimeTagValue(projectId ?? '', { tagId, value: value as TagWriteValue }, shownReleaseId)
        } catch (error) {
          if (isReleaseOutdated(error)) markWriteOutdated()
          throw error
        }
      },
      getVar: async (name) => (await readRuntimeVariable(projectId ?? '', name)).value,
      setVar: writeVariable,
      login: async (username, password) => {
        try {
          const res = await runtimeLogin(projectId ?? '', { username, password })
          return res.ok ? res.user : null
        } catch {
          return null
        }
      },
    }),
    [markWriteOutdated, projectId, shownReleaseId, writeVariable],
  )

  const tagValuesQuery = useTagValues(projectId ?? '', {
    mode: 'live',
    enabled: liveEnabled,
    consumer: 'runtime',
    tagIds: visibleTagIds,
    source: RUNTIME_TAG_SOURCE,
  })
  const serverValues = tagValuesQuery.data?.values ?? NO_VALUES
  const tagValues = useMemo(() => session.mergeValues(serverValues), [serverValues, session])
  const scopedScriptWriters = useMemo(() => session.wrapScriptWriters(scriptWriters), [scriptWriters, session])
  const tagListData = useRuntimeTagListData(publication?.id ?? '', RUNTIME_TAG_SOURCE, liveEnabled)
  const dataTableSource = useRuntimeDataTableSource(publication?.id ?? '')
  const monitoringSource = useMemo(() => runtimeMonitoringSource(publication?.id ?? 'runtime'), [publication?.id])
  const [stale, setStale] = useState(false)
  const snapshotProjectId = snapshot?.project.id
  const { clear: clearPopups } = popups

  const navigateToScreen = useCallback(
    (target: string) => {
      clearPopups()
      if (!snapshotProjectId) return
      const matched = snapshot?.screens?.find((s) => s.id === target || s.name === target)
      const targetScreenId = matched ? matched.id : target
      const basePath = buildScreenPath(snapshotProjectId, targetScreenId)
      navigate(`${basePath}${runtimeLocale ? `?lang=${encodeURIComponent(runtimeLocale)}` : ''}`)
    },
    [buildScreenPath, clearPopups, navigate, runtimeLocale, snapshot, snapshotProjectId],
  )

  const changeLocale = useCallback(
    (locale: string) => {
      if (projectId) storage.set(STORAGE_KEYS.runtimeLocale(projectId), locale)
      const next = new URLSearchParams(searchParams)
      next.set('lang', locale)
      setSearchParams(next)
    },
    [projectId, searchParams, setSearchParams],
  )

  if (isReleaseOutdated(publicationQuery.error))
    return <RuntimeMessage action={<ReloadButton />}>{t('runtime.release.outdated')}</RuntimeMessage>
  const loadError = projectQuery.error ?? publicationQuery.error
  if (loadError)
    return <RuntimeMessage tone="error">{getErrorMessage(loadError, t('runtime.loadError'))}</RuntimeMessage>
  if (!project || publicationQuery.isLoading) return <RuntimeMessage>{t('runtime.loading')}</RuntimeMessage>

  if (!publication || !snapshot) {
    return (
      <main className="grid h-screen place-items-center bg-background p-6">
        <Card className="max-w-md p-6 text-center">
          <h1 className="text-lg font-semibold">{t('runtime.notPublishedTitle')}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t('runtime.notPublishedDescription')}</p>
        </Card>
      </main>
    )
  }
  if (screen && screen.projectId !== project.id)
    return <RuntimeMessage tone="error">{t('runtime.foreignScreen')}</RuntimeMessage>
  if (!snapshot.screens.length) return <RuntimeMessage tone="error">{t('runtime.noScreenAccess')}</RuntimeMessage>
  if (screenId && !screen)
    return (
      <RuntimeMessage
        tone="error"
        action={
          <Button
            type="button"
            size="sm"
            onClick={() => {
              const basePath = buildScreenPath(project.id)
              navigate(`${basePath}${runtimeLocale ? `?lang=${encodeURIComponent(runtimeLocale)}` : ''}`)
            }}
          >
            {t('runtime.openStartScreen')}
          </Button>
        }
      >
        {t('runtime.screenNotAllowed')}
      </RuntimeMessage>
    )
  if (!activeScreenId || !screen) return <RuntimeMessage>{t('runtime.loadingStartup')}</RuntimeMessage>

  return (
    <ProjectDesignProvider project={snapshot.project}>
      <RuntimeScreenPathContext.Provider value={buildScreenPath}>
        <RuntimeCodeContext.Provider value={snapshot.codeAssets}>
          <TagListTableContext.Provider value={tagListData}>
            <DataTableSourceContext.Provider value={dataTableSource}>
              <MonitoringSourceContext.Provider value={monitoringSource}>
                <WidgetWriteGuardProvider>
                  <VariableWriterContext.Provider value={scopedVariableWriter}>
                    <WidgetViewerContext.Provider value={VIEWER_CONTEXT_VALUE}>
                      <RuntimeActionsProvider
                        {...{ projectId: projectId ?? '', stale, languages }}
                        onSetLanguage={changeLocale}
                      >
                        <ScriptRuntime
                          resolveText={resolveScriptText}
                          projectId={project.id}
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
                          showErrors={false}
                        >
                          <main className="h-screen h-dvh max-h-dvh overflow-hidden bg-black text-foreground">
                            {(writeOutdated || hasNewerRelease(project.activePublicationId, publication.id)) && (
                              <RuntimeReleaseNotice />
                            )}
                            {liveEnabled && (
                              <RuntimeLiveStatus
                                showBadge={false}
                                values={tagValues}
                                error={tagValuesQuery.error}
                                partialErrors={tagValuesQuery.data?.errors ?? []}
                                fetching={tagValuesQuery.isFetching}
                                updatedAt={tagValuesQuery.dataUpdatedAt}
                                onStaleChange={setStale}
                              />
                            )}
                            <ScaledStage
                              width={screen.width}
                              height={screen.height}
                              background={screenBackground(screen, snapshot.project)}
                              theme={screenThemeOf(screen.config, snapshot.project)}
                              mode={scaleMode}
                            >
                              <RuntimeWidgetCanvas
                                widgets={stageWidgets}
                                screenId={screen.id}
                                width={screen.width}
                                height={screen.height}
                                projectId={screen.projectId}
                                locale={runtimeLocale}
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
                                  handlers={eventHandlers}
                                  tagMaps={popups.tagMaps}
                                  projectId={project.id}
                                  screenDefaults={snapshot.project}
                                  locale={runtimeLocale}
                                  languages={languages}
                                  translations={translations}
                                  glossary={glossary}
                                  values={tagValues}
                                  onLocaleChange={changeLocale}
                                  onNavigate={navigateToScreen}
                                  onOpenPopup={popups.open}
                                  onClose={popups.close}
                                  onWriteTag={writeTag}
                                  screens={snapshot.screens}
                                  widgetsByScreen={snapshot.widgetsByScreen}
                                />
                              }
                            </ScaledStage>
                          </main>
                        </ScriptRuntime>
                      </RuntimeActionsProvider>
                    </WidgetViewerContext.Provider>
                  </VariableWriterContext.Provider>
                </WidgetWriteGuardProvider>
              </MonitoringSourceContext.Provider>
            </DataTableSourceContext.Provider>
          </TagListTableContext.Provider>
        </RuntimeCodeContext.Provider>
      </RuntimeScreenPathContext.Provider>
    </ProjectDesignProvider>
  )
}
