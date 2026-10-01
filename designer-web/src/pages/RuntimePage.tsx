import { useCallback, useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { paths } from '@/constants/routes'
import { RuntimeCodeContext } from '@/features/project-code/hooks/useRuntimeCodeAssets'
import { PROJECT_REFRESH_MS } from '@/features/projects/constants'
import { useProject, useProjectPublication } from '@/features/projects/hooks'
import type { ProjectLanguage, WidgetTranslation } from '@/features/projects/types'
import { localizeWidgets, resolveConfiguredLocale } from '@/features/projects/utils'
import { RuntimePopupDialog } from '@/features/screens/components/RuntimePopupDialog'
import { useTagValues, useTagWriter } from '@/features/tags/hooks'
import type { TagValueSnapshot } from '@/features/tags/types'
import { RuntimeWidgetCanvas } from '@/features/widgets/components/RuntimeWidgetCanvas'
import { usePopupStack } from '@/features/widgets/hooks/usePopupStack'
import type { DesignerWidget } from '@/features/widgets/types'
import { boundTagIds } from '@/features/widgets/utils/binding-values.utils'
import { isPopupWidget } from '@/features/widgets/utils/widget-model.utils'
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
 * Operator view of the published snapshot of a project. Live values flow only
 * while the project is running; the language comes from `?lang=`, the last
 * choice on this device, or the browser.
 */
export default function RuntimePage() {
  const { t } = useTranslation()
  const { projectId, screenId } = useParams<{ projectId: string; screenId?: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const projectQuery = useProject(projectId, { refetchInterval: PROJECT_REFRESH_MS })
  const publicationQuery = useProjectPublication(projectId)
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
    projectId ? storage.get(STORAGE_KEYS.runtimeLocale(projectId)) : null,
    ...(typeof navigator === 'undefined' ? [] : navigator.languages),
  ])
  const widgets = useMemo(
    () =>
      runtimeLocale && defaultLocale
        ? localizeWidgets(canonicalWidgets, translations, runtimeLocale, defaultLocale)
        : canonicalWidgets,
    [canonicalWidgets, defaultLocale, runtimeLocale, translations],
  )
  const popups = usePopupStack(`${projectId ?? ''}:${activeScreenId ?? ''}`)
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
  const writeTag = useTagWriter(projectId, 'runtime')
  const tagValuesQuery = useTagValues(projectId, {
    mode: 'live',
    enabled: liveEnabled,
    consumer: 'runtime',
    tagIds: visibleTagIds,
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
      if (projectId) storage.set(STORAGE_KEYS.runtimeLocale(projectId), locale)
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
