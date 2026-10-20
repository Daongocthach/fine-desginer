import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { MonitoringSourceContext, runtimeMonitoringSource } from '@/features/monitoring/hooks/useMonitoring'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { paths, ROUTES } from '@/constants/routes'
import { ScriptRuntime, type ScriptWriters } from '@/features/project-code/components/ScriptRuntime'
import { RuntimeCodeContext } from '@/features/project-code/hooks/useRuntimeCodeAssets'
import type { ProjectGlossaryTerm, ProjectLanguage, WidgetTranslation } from '@/features/projects/types'
import { applyGlossaryToWidgets, localizeWidgets, resolveConfiguredLocale } from '@/features/projects/utils'
import { RuntimePopupDialog } from '@/features/screens/components/RuntimePopupDialog'
import { useTagValues } from '@/features/tags/hooks'
import {
  readRuntimeVariable,
  VariableWriterContext,
  writeRuntimeVariable,
  type VariableWriter,
} from '@/features/variables'
import { handlerTagIds } from '@/features/widgets/utils/event-actions.utils'
import type { EventHandler } from '@/features/event-handlers/types'
import type { TagWriteValue } from '@/features/widgets/types'
import type { TagValueSnapshot } from '@/features/tags/types'
import { RuntimeWidgetCanvas } from '@/features/widgets/components/RuntimeWidgetCanvas'
import { WidgetWriteGuardProvider } from '@/features/widgets/components/WidgetWriteGuardProvider'
import { LiveDataStaleProvider } from '@/features/widgets/hooks/useLiveDataStale'
import { usePopupStack } from '@/features/widgets/hooks/usePopupStack'
import { applyPopupTagMaps, remapTagIds } from '@/features/widgets/utils/popup-params.utils'
import { DataTableSourceContext } from '@/features/widgets/hooks/useDataTableRows'
import { TagListTableContext } from '@/features/widgets/hooks/useTagListTable'
import type { DesignerWidget } from '@/features/widgets/types'
import { boundTagIds } from '@/features/widgets/utils/binding-values.utils'
import { isPopupWidget } from '@/features/widgets/utils/widget-model.utils'
import { selectCurrentUser, selectIsAuthenticated, selectIsAuthLoading, useAuthStore } from '@/providers/auth/authStore'
import { WidgetViewerContext } from '@/features/widgets/hooks'
import { getErrorMessage } from '@/services/api'
import { storage, STORAGE_KEYS } from '@/utils/storage'
import {
  useRuntimeAccess,
  useRuntimePublication,
  useRuntimeState,
  useRuntimeDataTableSource,
  useRuntimeTagListData,
  useRuntimeTagSource,
  useRuntimeTagWriter,
} from '../hooks/useRuntimeData'
import { useRestoreRuntimeSession } from '../hooks/useRuntimeSession'
import { useRuntimeReleaseReload } from '../hooks/useRuntimeReleaseReload'
import { useRuntimeSessionStore } from '../stores/runtime-session.store'
import type { RuntimeCredential } from '../types/runtime.types'
import { runtimeViewerKey } from '../utils/runtime-auth.utils'
import { designerLoginUrl } from '../utils/runtime-navigation.utils'
import { hasNewerRelease, isReleaseOutdated } from '../utils/runtime-release.utils'
import { writeRuntimeTagValue } from '../services/runtime.service'
import { RuntimeAuthScreen } from './RuntimeAuthScreen'
import { RuntimeLiveStatus } from './RuntimeLiveStatus'
import { RuntimeSessionBar } from './RuntimeSessionBar'
import { ScaledStage } from './ScaledStage'
import { composeMasterWidgets, masterScreenIdOf, resolveScaleMode } from '../utils/runtime-stage.utils'

const NO_VALUES: TagValueSnapshot = {}
const NO_WIDGETS: DesignerWidget[] = []
const NO_LANGUAGES: ProjectLanguage[] = []
const NO_TRANSLATIONS: WidgetTranslation[] = []
const NO_GLOSSARY: ProjectGlossaryTerm[] = []
const NO_HANDLERS: EventHandler[] = []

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
    <div
      role="status"
      className="fixed left-1/2 top-3 z-[20000] flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 shadow-lg dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
    >
      <span>{t('runtime.release.newRelease')}</span>
      <ReloadButton />
    </div>
  )
}

export interface RuntimeShellProps {
  /**
   * Release the Runtime build belongs to (from its index.html). Without it the
   * tab pins itself to the release it loads first.
   */
  pinnedReleaseId?: string
  /**
   * How a DESIGNER-mode project sends a signed-out viewer to the designer
   * login: a router redirect inside the designer app, or a full page load from
   * the standalone Runtime build.
   */
  designerLogin: 'route' | 'document'
}

/**
 * Runtime of a published project. Who may open it follows the project's
 * runtime mode: designer accounts (DESIGNER), the project's own runtime
 * accounts (PROJECT) or anyone, with optional sign-in (PUBLIC). The server
 * removes the widgets the viewer's role may not see.
 */
export function RuntimeShell({ pinnedReleaseId, designerLogin }: RuntimeShellProps) {
  const { t } = useTranslation()
  const { projectId } = useParams<{ projectId: string }>()
  const location = useLocation()
  const accessQuery = useRuntimeAccess(projectId)
  const access = accessQuery.data
  const ownAccounts = Boolean(access && access.mode !== 'DESIGNER')
  useRestoreRuntimeSession(projectId, ownAccounts)
  const designerAuthenticated = useAuthStore(selectIsAuthenticated)
  const designerLoading = useAuthStore(selectIsAuthLoading)
  const runtimeSession = useRuntimeSessionStore(
    useShallow((state) => ({ projectId: state.projectId, status: state.status, user: state.user })),
  )
  const [signingIn, setSigningIn] = useState(false)
  // The first release this tab loaded; later loads (sign-in, role change) must show the same one.
  const [loadedReleaseId, setLoadedReleaseId] = useState<string>()
  const releaseId = pinnedReleaseId || loadedReleaseId
  const sendToDesignerLogin =
    designerLogin === 'document' && access?.mode === 'DESIGNER' && !designerLoading && !designerAuthenticated

  useEffect(() => {
    if (sendToDesignerLogin) window.location.assign(designerLoginUrl(`${location.pathname}${location.search}`))
  }, [location.pathname, location.search, sendToDesignerLogin])

  if (accessQuery.error)
    return <RuntimeMessage tone="error">{getErrorMessage(accessQuery.error, t('runtime.loadError'))}</RuntimeMessage>
  if (!projectId || !access) return <RuntimeMessage>{t('runtime.loading')}</RuntimeMessage>

  if (access.mode === 'DESIGNER') {
    if (designerLoading || sendToDesignerLogin) return <RuntimeMessage>{t('auth.checkingSession')}</RuntimeMessage>
    if (!designerAuthenticated) return <Navigate to={ROUTES.login} replace state={{ from: location.pathname }} />
    return (
      <RuntimeView
        projectId={projectId}
        credential="designer"
        viewerKey="designer"
        releaseId={releaseId}
        onLoaded={setLoadedReleaseId}
      />
    )
  }

  const ownSession = runtimeSession.projectId === projectId ? runtimeSession : null
  if (!ownSession || ownSession.status === 'idle' || ownSession.status === 'restoring')
    return <RuntimeMessage>{t('auth.checkingSession')}</RuntimeMessage>
  const user = ownSession.user
  if (!user && (access.mode === 'PROJECT' || signingIn))
    return (
      <RuntimeAuthScreen access={access} onCancel={access.mode === 'PUBLIC' ? () => setSigningIn(false) : undefined} />
    )
  return (
    <>
      <RuntimeView
        projectId={projectId}
        credential="runtime"
        viewerKey={runtimeViewerKey('runtime', user?.id)}
        releaseId={releaseId}
        onLoaded={setLoadedReleaseId}
      />
      <RuntimeSessionBar
        projectId={projectId}
        user={user}
        onSignIn={access.mode === 'PUBLIC' ? () => setSigningIn(true) : undefined}
      />
    </>
  )
}

interface RuntimeViewProps {
  projectId: string
  credential: RuntimeCredential
  viewerKey: string
  releaseId?: string
  onLoaded: (releaseId: string) => void
}

/**
 * Operator view of the published snapshot of a project. Live values flow only
 * while the project is running; the language comes from `?lang=`, the last
 * choice on this device, or the browser. A publish or rollback reloads the page
 * to load the active release and its matching Runtime build.
 */
function RuntimeView({ projectId, credential, viewerKey, releaseId, onLoaded }: RuntimeViewProps) {
  const designerUser = useAuthStore(selectCurrentUser)
  const runtimeUser = useRuntimeSessionStore((s) => s.user)
  const viewerName =
    credential === 'designer'
      ? designerUser?.displayName || designerUser?.username || null
      : runtimeUser?.displayName || runtimeUser?.username || null

  const viewerContextValue = useMemo(() => ({ name: viewerName }), [viewerName])

  const { t } = useTranslation()
  const { screenId } = useParams<{ screenId?: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [writeOutdated, setWriteOutdated] = useState(false)
  const projectQuery = useRuntimeState(projectId, { credential, viewerKey, enabled: true })
  const publicationQuery = useRuntimePublication(projectId, { credential, viewerKey, enabled: true, releaseId })
  const tagSource = useRuntimeTagSource(credential)
  const project = projectQuery.data
  const publication = publicationQuery.data
  useRuntimeReleaseReload(
    writeOutdated ||
      hasNewerRelease(project?.activePublicationId, publication?.id ?? releaseId) ||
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
    storage.get(STORAGE_KEYS.runtimeLocale(projectId)),
    ...(typeof navigator === 'undefined' ? [] : navigator.languages),
  ])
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
  const popups = usePopupStack(`${projectId}:${activeScreenId ?? ''}`)
  const activePopupIsWidget = widgets.some((widget) => widget.id === popups.activeId && isPopupWidget(widget))
  // Parameterized popups show the tags their opener passed instead of their own.
  const stageWidgets = useMemo(() => applyPopupTagMaps(widgets, popups.tagMaps), [popups.tagMaps, widgets])
  const liveWidgets = useMemo(
    () => applyPopupTagMaps(canonicalWidgets, popups.tagMaps),
    [canonicalWidgets, popups.tagMaps],
  )
  // Only the tags of the visible screen and popup screen are polled.
  const eventHandlers = snapshot?.eventHandlers ?? NO_HANDLERS
  // Handlers of this screen and of the project read their tags too.
  const activeHandlers = useMemo(
    () => eventHandlers.filter((handler) => !handler.screenId || handler.screenId === activeScreenId),
    [activeScreenId, eventHandlers],
  )
  const visibleTagIds = useMemo(
    () =>
      [
        ...new Set([
          ...boundTagIds(
            liveWidgets,
            popups.activeId && !activePopupIsWidget
              ? remapTagIds(snapshot?.widgetsByScreen[popups.activeId], popups.activeTagMap)
              : undefined,
          ),
          ...handlerTagIds(activeHandlers),
        ]),
      ].sort(),
    [activeHandlers, activePopupIsWidget, liveWidgets, popups.activeId, popups.activeTagMap, snapshot],
  )
  const markWriteOutdated = useCallback(() => setWriteOutdated(true), [])
  // Writes carry the release on screen: an old tab cannot write with the rules of a newer release.
  const writeTag = useRuntimeTagWriter(projectId, credential, publication?.id, markWriteOutdated)
  // Scripts write internal variables with the release on screen, like tag writes.
  const shownReleaseId = publication?.id
  const writeVariable = useCallback<VariableWriter>(
    async (name, value) => {
      try {
        await writeRuntimeVariable(projectId ?? '', credential, { name, value }, shownReleaseId)
      } catch (error) {
        if (isReleaseOutdated(error)) markWriteOutdated()
        throw error
      }
    },
    [credential, markWriteOutdated, projectId, shownReleaseId],
  )
  // Scripts write through the same runtime endpoints as widgets (role, release and limits checked by the
  // server); unlike the widget writer they reject with the server error instead of showing a toast.
  const scriptWriters = useMemo<ScriptWriters>(
    () => ({
      writeTag: async (tagId, value) => {
        try {
          await writeRuntimeTagValue(
            projectId ?? '',
            credential,
            { tagId, value: value as TagWriteValue },
            shownReleaseId,
          )
        } catch (error) {
          if (isReleaseOutdated(error)) markWriteOutdated()
          throw error
        }
      },
      getVar: async (name) => (await readRuntimeVariable(projectId ?? '', credential, name)).value,
      setVar: writeVariable,
    }),
    [credential, markWriteOutdated, projectId, shownReleaseId, writeVariable],
  )
  const tagValuesQuery = useTagValues(projectId, {
    mode: 'live',
    enabled: liveEnabled,
    consumer: 'runtime',
    tagIds: visibleTagIds,
    source: tagSource,
  })
  const tagValues = tagValuesQuery.data?.values ?? NO_VALUES
  // Tag list tables read their own page of tags; keyed by release so a reload never mixes filters.
  const tagListData = useRuntimeTagListData(credential, `${viewerKey}:${publication?.id ?? ''}`, tagSource, liveEnabled)
  const dataTableSource = useRuntimeDataTableSource(credential, `${viewerKey}:${publication?.id ?? ''}`)
  const monitoringSource = useMemo(() => runtimeMonitoringSource(credential, viewerKey), [credential, viewerKey])
  const [stale, setStale] = useState(false)
  const snapshotProjectId = snapshot?.project.id
  const { clear: clearPopups } = popups
  const loadedId = publication?.id

  useEffect(() => {
    if (loadedId && !releaseId) onLoaded(loadedId)
  }, [loadedId, onLoaded, releaseId])

  // Stable callbacks, so memoized widgets are not re-rendered by every poll.
  const navigateToScreen = useCallback(
    (targetScreenId: string) => {
      clearPopups()
      if (!snapshotProjectId) return
      navigate(
        `${paths.runtime(snapshotProjectId, targetScreenId)}${runtimeLocale ? `?lang=${encodeURIComponent(runtimeLocale)}` : ''}`,
      )
    },
    [clearPopups, navigate, runtimeLocale, snapshotProjectId],
  )
  const changeLocale = useCallback(
    (locale: string) => {
      storage.set(STORAGE_KEYS.runtimeLocale(projectId), locale)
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
        <section className="max-w-md rounded-md border bg-card p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold">{t('runtime.notPublishedTitle')}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t('runtime.notPublishedDescription')}</p>
        </section>
      </main>
    )
  }
  if (screen && screen.projectId !== project.id)
    return <RuntimeMessage tone="error">{t('runtime.foreignScreen')}</RuntimeMessage>
  if (!activeScreenId || !screen) return <RuntimeMessage>{t('runtime.loadingStartup')}</RuntimeMessage>

  return (
    <RuntimeCodeContext.Provider value={snapshot.codeAssets}>
      <TagListTableContext.Provider value={tagListData}>
        <DataTableSourceContext.Provider value={dataTableSource}>
          <MonitoringSourceContext.Provider value={monitoringSource}>
            <WidgetWriteGuardProvider>
              <VariableWriterContext.Provider value={writeVariable}>
                <WidgetViewerContext.Provider value={viewerContextValue}>
                  <LiveDataStaleProvider stale={stale}>
                    <ScriptRuntime
                      projectId={project.id}
                      projectName={snapshot.project.name}
                      screen={{ id: screen.id, name: screen.name }}
                      handlers={activeHandlers}
                      writers={scriptWriters}
                      values={tagValues}
                      onNavigate={navigateToScreen}
                      onOpenPopup={popups.open}
                      onClosePopup={popups.close}
                      onWriteTag={writeTag}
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
                          background={screen.background}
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
                            popupStack={popups.stack}
                            onLocaleChange={changeLocale}
                            onNavigate={navigateToScreen}
                            onOpenPopup={popups.open}
                            onClosePopup={popups.close}
                            onWriteTag={writeTag}
                          />
                        </ScaledStage>
                        {!activePopupIsWidget && (
                          <RuntimePopupDialog
                            popupScreenId={popups.activeId}
                            tagMap={popups.activeTagMap}
                            projectId={project.id}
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
                        )}
                      </main>
                    </ScriptRuntime>
                  </LiveDataStaleProvider>
                </WidgetViewerContext.Provider>
              </VariableWriterContext.Provider>
            </WidgetWriteGuardProvider>
          </MonitoringSourceContext.Provider>
        </DataTableSourceContext.Provider>
      </TagListTableContext.Provider>
    </RuntimeCodeContext.Provider>
  )
}
