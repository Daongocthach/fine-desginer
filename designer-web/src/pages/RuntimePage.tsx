import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { paths, ROUTES } from '@/constants/routes'
import { RuntimeCodeContext } from '@/features/project-code/hooks/useRuntimeCodeAssets'
import type { ProjectLanguage, WidgetTranslation } from '@/features/projects/types'
import { localizeWidgets, resolveConfiguredLocale } from '@/features/projects/utils'
import { RuntimeAuthScreen } from '@/features/runtime/components/RuntimeAuthScreen'
import { RuntimeSessionBar } from '@/features/runtime/components/RuntimeSessionBar'
import {
  useRuntimeAccess,
  useRuntimePublication,
  useRuntimeState,
  useRuntimeTagSource,
  useRuntimeTagWriter,
} from '@/features/runtime/hooks/useRuntimeData'
import { useRestoreRuntimeSession } from '@/features/runtime/hooks/useRuntimeSession'
import { useRuntimeSessionStore } from '@/features/runtime/stores/runtime-session.store'
import type { RuntimeCredential } from '@/features/runtime/types/runtime.types'
import { runtimeViewerKey } from '@/features/runtime/utils/runtime-auth.utils'
import { RuntimePopupDialog } from '@/features/screens/components/RuntimePopupDialog'
import { useTagValues } from '@/features/tags/hooks'
import type { TagValueSnapshot } from '@/features/tags/types'
import { RuntimeWidgetCanvas } from '@/features/widgets/components/RuntimeWidgetCanvas'
import { usePopupStack } from '@/features/widgets/hooks/usePopupStack'
import type { DesignerWidget } from '@/features/widgets/types'
import { boundTagIds } from '@/features/widgets/utils/binding-values.utils'
import { isPopupWidget } from '@/features/widgets/utils/widget-model.utils'
import { selectIsAuthenticated, selectIsAuthLoading, useAuthStore } from '@/providers/auth/authStore'
import { getErrorMessage } from '@/services/api'
import { storage, STORAGE_KEYS } from '@/utils/storage'

const NO_VALUES: TagValueSnapshot = {}
const NO_WIDGETS: DesignerWidget[] = []
const NO_LANGUAGES: ProjectLanguage[] = []
const NO_TRANSLATIONS: WidgetTranslation[] = []

function RuntimeMessage({ tone = 'muted', children }: { tone?: 'muted' | 'error'; children: ReactNode }) {
  return (
    <main
      role={tone === 'error' ? 'alert' : 'status'}
      className={
        tone === 'error'
          ? 'grid h-screen place-items-center bg-background p-6 text-center text-destructive'
          : 'grid h-screen place-items-center bg-background text-muted-foreground'
      }
    >
      {children}
    </main>
  )
}

/**
 * Runtime of a published project. Who may open it follows the project's
 * runtime mode: designer accounts (DESIGNER), the project's own runtime
 * accounts (PROJECT) or anyone, with optional sign-in (PUBLIC). The server
 * removes the widgets the viewer's role may not see.
 */
export default function RuntimePage() {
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

  if (accessQuery.error)
    return <RuntimeMessage tone="error">{getErrorMessage(accessQuery.error, t('runtime.loadError'))}</RuntimeMessage>
  if (!projectId || !access) return <RuntimeMessage>{t('runtime.loading')}</RuntimeMessage>

  if (access.mode === 'DESIGNER') {
    if (designerLoading) return <RuntimeMessage>{t('auth.checkingSession')}</RuntimeMessage>
    if (!designerAuthenticated) return <Navigate to={ROUTES.login} replace state={{ from: location.pathname }} />
    return <RuntimeView projectId={projectId} credential="designer" viewerKey="designer" />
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
      <RuntimeView projectId={projectId} credential="runtime" viewerKey={runtimeViewerKey('runtime', user?.id)} />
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
}

/**
 * Operator view of the published snapshot of a project. Live values flow only
 * while the project is running; the language comes from `?lang=`, the last
 * choice on this device, or the browser.
 */
function RuntimeView({ projectId, credential, viewerKey }: RuntimeViewProps) {
  const { t } = useTranslation()
  const { screenId } = useParams<{ screenId?: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const projectQuery = useRuntimeState(projectId, { credential, viewerKey, enabled: true })
  const publicationQuery = useRuntimePublication(projectId, { credential, viewerKey, enabled: true })
  const tagSource = useRuntimeTagSource(credential)
  const project = projectQuery.data
  const publication = publicationQuery.data
  const snapshot = publication?.snapshot
  const activeScreenId = screenId || snapshot?.project.defaultScreenId || undefined
  const liveEnabled = Boolean(publication && project?.status === 'RUNNING')
  const screen = snapshot?.screens.find((item) => item.id === activeScreenId)
  const canonicalWidgets = (activeScreenId && snapshot?.widgetsByScreen[activeScreenId]) || NO_WIDGETS
  const languages = snapshot?.languages ?? NO_LANGUAGES
  const translations = snapshot?.translations ?? NO_TRANSLATIONS
  const defaultLocale = languages.find((language) => language.isDefault)?.locale ?? languages[0]?.locale
  const runtimeLocale = resolveConfiguredLocale(languages, [
    searchParams.get('lang'),
    storage.get(STORAGE_KEYS.runtimeLocale(projectId)),
    ...(typeof navigator === 'undefined' ? [] : navigator.languages),
  ])
  const widgets = useMemo(
    () =>
      runtimeLocale && defaultLocale
        ? localizeWidgets(canonicalWidgets, translations, runtimeLocale, defaultLocale)
        : canonicalWidgets,
    [canonicalWidgets, defaultLocale, runtimeLocale, translations],
  )
  const popups = usePopupStack(`${projectId}:${activeScreenId ?? ''}`)
  const activePopupIsWidget = widgets.some((widget) => widget.id === popups.activeId && isPopupWidget(widget))
  // Only the tags of the visible screen and popup screen are polled.
  const visibleTagIds = useMemo(
    () =>
      boundTagIds(
        canonicalWidgets,
        popups.activeId && !activePopupIsWidget ? snapshot?.widgetsByScreen[popups.activeId] : undefined,
      ),
    [activePopupIsWidget, canonicalWidgets, popups.activeId, snapshot],
  )
  const writeTag = useRuntimeTagWriter(projectId, credential)
  const tagValuesQuery = useTagValues(projectId, {
    mode: 'live',
    enabled: liveEnabled,
    consumer: 'runtime',
    tagIds: visibleTagIds,
    source: tagSource,
  })
  const tagValues = tagValuesQuery.data?.values ?? NO_VALUES
  const snapshotProjectId = snapshot?.project.id
  const { clear: clearPopups } = popups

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
      <main className="h-screen h-dvh max-h-dvh overflow-auto bg-black text-foreground">
        <section className="min-h-full min-w-full">
          <div
            className="relative shrink-0 origin-top-left overflow-hidden"
            style={{ width: screen.width, height: screen.height, backgroundColor: screen.background || '#ffffff' }}
          >
            <RuntimeWidgetCanvas
              widgets={widgets}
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
          </div>
        </section>
        {!activePopupIsWidget && (
          <RuntimePopupDialog
            popupScreenId={popups.activeId}
            projectId={project.id}
            locale={runtimeLocale}
            languages={languages}
            translations={translations}
            values={tagValues}
            onLocaleChange={changeLocale}
            onNavigate={navigateToScreen}
            onOpenPopup={popups.open}
            onClose={popups.close}
            screens={snapshot.screens}
            widgetsByScreen={snapshot.widgetsByScreen}
          />
        )}
      </main>
    </RuntimeCodeContext.Provider>
  )
}
