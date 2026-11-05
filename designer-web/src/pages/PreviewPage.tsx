import { screenBackground, screenThemeOf } from '@/features/screens/utils/screen-theme.utils'
import { useCallback, useMemo, useState } from 'react'
import { MonitoringSourceContext, PREVIEW_MONITORING_SOURCE } from '@/features/monitoring/hooks/useMonitoring'
import { Terminal } from 'lucide-react'
import { useEventHandlers } from '@/features/event-handlers/hooks'
import { ScriptConsolePanel } from '@/features/project-code/components/ScriptConsolePanel'
import { ScriptRuntime, type ScriptWriters } from '@/features/project-code/components/ScriptRuntime'
import type { ScriptHostController } from '@/features/project-code/script-host/script-host'
import { writeTagValue } from '@/features/tags/services/tag.service'
import { readProjectVariable } from '@/features/variables'
import type { TagWriteValue } from '@/features/widgets/types'
import { handlerTagIds } from '@/features/widgets/utils/event-actions.utils'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { paths } from '@/constants/routes'
import { useProject, useProjectGlossary, useProjectLanguages, useProjectTranslations } from '@/features/projects/hooks'
import type { ProjectGlossaryTerm, ProjectLanguage, WidgetTranslation } from '@/features/projects/types'
import { applyGlossaryToWidgets, localizeWidgets, resolveConfiguredLocale } from '@/features/projects/utils'
import { RuntimePopupDialog } from '@/features/screens/components/RuntimePopupDialog'
import { useScreen } from '@/features/screens/hooks'
import { useTagValues, useTagWriter } from '@/features/tags/hooks'
import { useDesignerVariableWriter, VariableWriterContext } from '@/features/variables'
import type { TagValueSnapshot } from '@/features/tags/types'
import { RuntimeLiveStatus } from '@/features/runtime/components/RuntimeLiveStatus'
import { RuntimePreviewAccessBar } from '@/features/runtime/components/RuntimePreviewAccessBar'
import { useRuntimeRoles, useRuntimeSettings } from '@/features/runtime/hooks/useRuntimeAdmin'
import { usePreviewAuthControls } from '@/features/runtime/hooks/usePreviewAuthControls'
import type { RuntimePreviewViewer, RuntimeUser } from '@/features/runtime/types/runtime.types'
import { filterWidgetsForRole, isAllowedForRole } from '@/features/runtime/utils/widget-access.utils'
import { toast } from '@/common/components/ui/sonner'
import { Toggle } from '@/common/components/ui/toggle'
import { RuntimeWidgetCanvas } from '@/features/widgets/components/RuntimeWidgetCanvas'
import { WidgetWriteGuardProvider } from '@/features/widgets/components/WidgetWriteGuardProvider'
import { RuntimeActionsProvider } from '@/features/runtime/components/RuntimeActionsProvider'
import { usePopupStack } from '@/features/widgets/hooks/usePopupStack'
import { applyPopupTagMaps, remapTagIds } from '@/features/widgets/utils/popup-params.utils'
import { ScaledStage } from '@/features/runtime/components/ScaledStage'
import { composeMasterWidgets, masterScreenIdOf, resolveScaleMode } from '@/features/runtime/utils/runtime-stage.utils'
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
import { RuntimeAuthContext, WidgetSampleModeContext, WidgetViewerContext } from '@/features/widgets/hooks'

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
 * Laid out exactly like the runtime: no header, canvas at the top-left on black. The designer can
 * run it as a runtime role or signed in with a runtime test account to check what each role sees.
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
  const languagesQuery = useProjectLanguages(screen?.projectId)
  const translationsQuery = useProjectTranslations(screen?.projectId)
  const glossaryQuery = useProjectGlossary(screen?.projectId)
  const screenWidgets = widgetsQuery.data ?? NO_WIDGETS
  // The master (frame) screen's widgets are drawn below the screen's own.
  const masterScreenId = masterScreenIdOf(screen?.config, screenId)
  const masterWidgetsQuery = useScreenWidgets(masterScreenId)
  const masterWidgets = masterScreenId ? (masterWidgetsQuery.data ?? NO_WIDGETS) : NO_WIDGETS
  // Run as the designer (everything), a guest, a runtime role or a runtime test account (its role).
  const [previewViewer, setPreviewViewer] = useState<RuntimePreviewViewer>({ kind: 'designer' })
  const rolesQuery = useRuntimeRoles(screen?.projectId)
  const runtimeSettingsQuery = useRuntimeSettings(screen?.projectId)
  // undefined: the designer (no filtering); null: a guest.
  const previewRoleId =
    previewViewer.kind === 'role'
      ? previewViewer.roleId
      : previewViewer.kind === 'account'
        ? previewViewer.user.roleId
        : previewViewer.kind === 'anonymous'
          ? null
          : undefined
  const previewRole = rolesQuery.data?.find((role) => role.id === previewRoleId)
  const canonicalWidgets = useMemo(() => {
    const composed = composeMasterWidgets(screenWidgets, masterWidgets)
    return previewRoleId === undefined ? composed : filterWidgetsForRole(composed, previewRoleId)
  }, [masterWidgets, previewRoleId, screenWidgets])
  const scaleMode = resolveScaleMode(searchParams.get('scale'), screen?.config?.scaleMode)
  const languages = languagesQuery.data ?? NO_LANGUAGES
  const translations = translationsQuery.data ?? NO_TRANSLATIONS
  const glossary = glossaryQuery.data ?? NO_GLOSSARY
  const defaultLocale = languages.find((language) => language.isDefault)?.locale ?? languages[0]?.locale
  const previewLocale = resolveConfiguredLocale(languages, [searchParams.get('lang'), defaultLocale])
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
  const activePopupIsWidget = widgets.some((widget) => widget.id === popups.activeId && isPopupWidget(widget))
  // Parameterized popups show the tags their opener passed instead of their own.
  const stageWidgets = useMemo(() => applyPopupTagMaps(widgets, popups.tagMaps), [popups.tagMaps, widgets])
  const liveWidgets = useMemo(
    () => applyPopupTagMaps(canonicalWidgets, popups.tagMaps),
    [canonicalWidgets, popups.tagMaps],
  )
  // Same query as RuntimePopupDialog, so the popup screen's widgets are fetched once.
  const popupWidgetsQuery = useScreenWidgets(activePopupIsWidget ? undefined : popups.activeId)
  const handlersQuery = useEventHandlers(screen?.projectId)
  const activeHandlers = useMemo(
    () => (handlersQuery.data ?? []).filter((handler) => handler.screenId === screenId),
    [handlersQuery.data, screenId],
  )
  const visibleTagIds = useMemo(
    () =>
      [
        ...new Set([
          ...boundTagIds(
            liveWidgets,
            activePopupIsWidget ? undefined : remapTagIds(popupWidgetsQuery.data, popups.activeTagMap),
          ),
          ...handlerTagIds(activeHandlers),
        ]),
      ].sort(),
    [activeHandlers, activePopupIsWidget, liveWidgets, popupWidgetsQuery.data, popups.activeTagMap],
  )
  const designerWriteTag = useTagWriter(screen?.projectId, 'designer')
  const roleCanWrite =
    previewRoleId === undefined || Boolean(previewRoleId && previewRole?.permissions.includes('tags.write'))
  const writeTag = useCallback(
    async (tagId: string, value: TagWriteValue) => {
      if (roleCanWrite) return designerWriteTag(tagId, value)
      toast.error(t('runtime.preview.cannotWrite'))
      return false
    },
    [designerWriteTag, roleCanWrite, t],
  )
  // Scripts write internal variables with the designer connection, like tag writes.
  const writeVariable = useDesignerVariableWriter(screen?.projectId, 'designer')
  const previewProjectId = screen?.projectId
  // Scripts write with the designer connection; failures reject with the server error.
  const scriptWriters = useMemo<ScriptWriters | null>(
    () =>
      previewProjectId
        ? {
            writeTag: async (tagId, value) => {
              await writeTagValue(previewProjectId, { tagId, value: value as TagWriteValue, consumer: 'designer' })
            },
            getVar: async (name) => (await readProjectVariable(previewProjectId, { name, consumer: 'designer' })).value,
            setVar: writeVariable,
          }
        : null,
    [previewProjectId, writeVariable],
  )
  const [consoleOpen, setConsoleOpen] = useState(false)
  const [screenHost, setScreenHost] = useState<ScriptHostController | null>(null)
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

  // Sign-in buttons of the screen: a test account runs the preview as that account, then back to `?next=`.
  const nextScreenId = searchParams.get('next')
  const authControls = usePreviewAuthControls({
    projectId: screen?.projectId,
    onSignedIn: useCallback(
      (user: RuntimeUser) => {
        setPreviewViewer({ kind: 'account', user })
        if (nextScreenId) navigateToScreen(nextScreenId)
      },
      [navigateToScreen, nextScreenId],
    ),
    onSignedOut: useCallback(() => setPreviewViewer({ kind: 'anonymous' }), []),
  })
  const loginScreenId = runtimeSettingsQuery.data?.loginScreenId ?? null

  const currentUser = useAuthStore(selectCurrentUser)
  // Sample data stays available through `?demo=1`; the page itself has no chrome, like the runtime.
  const isDemo = searchParams.get('demo') === '1'
  const viewerContextValue = useMemo(
    () => ({
      name:
        previewViewer.kind === 'account'
          ? previewViewer.user.employeeCode
          : currentUser?.displayName || currentUser?.username || null,
      role: previewViewer.kind === 'account' ? (previewViewer.user.role?.code ?? null) : null,
    }),
    [currentUser, previewViewer],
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

  const accessBar = (
    <RuntimePreviewAccessBar
      projectId={screen.projectId}
      roles={rolesQuery.data ?? []}
      viewer={previewViewer}
      onChange={setPreviewViewer}
    />
  )
  if (previewRoleId !== undefined && !isAllowedForRole(screen.config, previewRoleId)) {
    // Like the runtime: sign in on the project's sign-in screen, then come back.
    if (loginScreenId && loginScreenId !== screen.id)
      return (
        <Navigate
          replace
          to={`${paths.preview(loginScreenId)}?${new URLSearchParams({
            next: screen.id,
            ...(previewLocale ? { lang: previewLocale } : {}),
          })}`}
        />
      )
    return (
      <>
        <main role="alert" className="grid h-screen place-items-center bg-background p-6 text-center text-destructive">
          {previewRole
            ? t('runtime.preview.screenHidden', { name: previewRole.name })
            : t('runtime.preview.screenHiddenGuest')}
        </main>
        {accessBar}
      </>
    )
  }

  return (
    <RuntimeAuthContext.Provider value={authControls}>
      <TagListTableContext.Provider value={PREVIEW_TAG_LIST_DATA}>
        <DataTableSourceContext.Provider value={PREVIEW_DATA_TABLE_SOURCE}>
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
                        projectId={screen.projectId}
                        screen={{ id: screen.id, name: screen.name }}
                        handlers={activeHandlers}
                        writers={scriptWriters}
                        values={tagValues}
                        onNavigate={navigateToScreen}
                        onOpenPopup={popups.open}
                        onClosePopup={popups.close}
                        onWriteTag={writeTag}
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
                          )}
                          {accessBar}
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
        </DataTableSourceContext.Provider>
      </TagListTableContext.Provider>
    </RuntimeAuthContext.Provider>
  )
}
