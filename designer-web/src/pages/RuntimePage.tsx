import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { boundTagIds, type TagValueSnapshot } from '@/features/designer/binding-values'
import { useTagValues } from '@/features/designer/hooks/use-tag-values'
import { useProject, useProjectPublication } from '@/features/projects/use-projects'
import RuntimePopupDialog from '@/features/screens/components/RuntimePopupDialog'
import RuntimeWidgetCanvas from '@/features/widgets/common/RuntimeWidgetCanvas'
import { RuntimeCodeContext } from '@/features/project-code/runtime-code-context'
import { localizeWidgets, localeStorageKey, resolveConfiguredLocale } from '@/utils/project-localization'
import { storage } from '@/utils/storage'

const NO_VALUES: TagValueSnapshot = {}
const NO_POPUPS: string[] = []

export default function RuntimePage() {
  const { projectId, screenId } = useParams<{ projectId: string; screenId?: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const projectQuery = useProject(projectId)
  const publicationQuery = useProjectPublication(projectId)
  const { refetch: refetchProject } = projectQuery
  const project = projectQuery.data
  const publication = publicationQuery.data
  const snapshot = publication?.snapshot
  const activeScreenId = screenId || snapshot?.project.defaultScreenId || undefined
  const liveEnabled = Boolean(publication && project?.status === 'RUNNING')
  const screen = snapshot?.screens.find((item) => item.id === activeScreenId)
  const canonicalWidgets = useMemo(
    () => (activeScreenId ? (snapshot?.widgetsByScreen[activeScreenId] ?? []) : []),
    [activeScreenId, snapshot],
  )
  const languages = useMemo(() => snapshot?.languages ?? [], [snapshot])
  const translations = useMemo(() => snapshot?.translations ?? [], [snapshot])
  const defaultLocale = languages.find((language) => language.isDefault)?.locale ?? languages[0]?.locale
  const runtimeLocale = resolveConfiguredLocale(languages, [
    searchParams.get('lang'),
    projectId ? storage.get(localeStorageKey(projectId)) : null,
    ...(typeof navigator === 'undefined' ? [] : navigator.languages),
  ])
  const widgets = useMemo(
    () =>
      runtimeLocale && defaultLocale
        ? localizeWidgets(canonicalWidgets, translations, runtimeLocale, defaultLocale)
        : canonicalWidgets,
    [canonicalWidgets, defaultLocale, runtimeLocale, translations],
  )
  const popupOwnerId = `${projectId ?? ''}:${activeScreenId ?? ''}`
  const [popupState, setPopupState] = useState<{ ownerId: string; ids: string[] }>({
    ownerId: popupOwnerId,
    ids: [],
  })
  const popupStack = popupState.ownerId === popupOwnerId ? popupState.ids : NO_POPUPS
  const activePopupId = popupStack.at(-1)
  const activePopupIsWidget = widgets.some(
    (widget) => widget.id === activePopupId && widget.type.toUpperCase() === 'POPUP',
  )
  // Only the tags of the visible screen and popup screen are polled.
  const visibleTagIds = useMemo(
    () =>
      boundTagIds(
        canonicalWidgets,
        activePopupId && !activePopupIsWidget ? snapshot?.widgetsByScreen[activePopupId] : undefined,
      ),
    [activePopupId, activePopupIsWidget, canonicalWidgets, snapshot],
  )
  const tagValuesQuery = useTagValues(projectId, 'live', liveEnabled, 'runtime', visibleTagIds)
  const tagValues = tagValuesQuery.data?.values ?? NO_VALUES

  // Stable callbacks, so memoized widgets are not re-rendered by every poll.
  const openPopup = useCallback(
    (popupTargetId: string) => {
      setPopupState((current) => {
        const ids = current.ownerId === popupOwnerId ? current.ids : []
        return ids.includes(popupTargetId) || ids.length >= 8
          ? { ownerId: popupOwnerId, ids }
          : { ownerId: popupOwnerId, ids: [...ids, popupTargetId] }
      })
    },
    [popupOwnerId],
  )
  const closePopup = useCallback(
    () =>
      setPopupState((current) => ({
        ownerId: popupOwnerId,
        ids: (current.ownerId === popupOwnerId ? current.ids : []).slice(0, -1),
      })),
    [popupOwnerId],
  )
  const snapshotProjectId = snapshot?.project.id
  const navigateToScreen = useCallback(
    (targetScreenId: string) => {
      setPopupState({ ownerId: popupOwnerId, ids: [] })
      if (!snapshotProjectId) return
      navigate(
        `/runtime/${snapshotProjectId}/${targetScreenId}${runtimeLocale ? `?lang=${encodeURIComponent(runtimeLocale)}` : ''}`,
      )
    },
    [navigate, popupOwnerId, runtimeLocale, snapshotProjectId],
  )
  const changeLocale = useCallback(
    (locale: string) => {
      if (projectId) storage.set(localeStorageKey(projectId), locale)
      const next = new URLSearchParams(searchParams)
      next.set('lang', locale)
      setSearchParams(next)
    },
    [projectId, searchParams, setSearchParams],
  )

  useEffect(() => {
    let timer: number | undefined
    const sync = () => {
      if (document.visibilityState === 'visible') void refetchProject()
    }
    const start = () => {
      if (timer === undefined) timer = window.setInterval(sync, 5_000)
    }
    const stop = () => {
      if (timer !== undefined) {
        window.clearInterval(timer)
        timer = undefined
      }
    }
    const handleVisibility = () => (document.visibilityState === 'visible' ? start() : stop())
    document.addEventListener('visibilitychange', handleVisibility)
    start()
    return () => {
      stop()
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [refetchProject])

  const loadError = projectQuery.error ?? publicationQuery.error

  if (loadError) {
    return (
      <main className="grid h-screen place-items-center bg-background p-6 text-center text-destructive">
        {loadError instanceof Error ? loadError.message : 'Không thể tải chế độ xuất bản.'}
      </main>
    )
  }
  if (!project || publicationQuery.isLoading) {
    return (
      <main className="grid h-screen place-items-center bg-background text-muted-foreground">
        Đang tải bản xuất bản…
      </main>
    )
  }
  if (!publication || !snapshot) {
    return (
      <main className="grid h-screen place-items-center bg-background p-6">
        <section className="max-w-md rounded-md border bg-card p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold">Dự án chưa được xuất bản</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Xuất bản dự án từ danh sách dự án trước khi mở chế độ runtime.
          </p>
        </section>
      </main>
    )
  }
  if (screen && screen.projectId !== project.id) {
    return (
      <main className="grid h-screen place-items-center bg-background p-6 text-center text-destructive">
        Màn hình không thuộc dự án đã xuất bản.
      </main>
    )
  }
  if (!activeScreenId || !screen) {
    return (
      <main className="grid h-screen place-items-center bg-background text-muted-foreground">
        Đang tải màn hình khởi động…
      </main>
    )
  }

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
              popupStack={popupStack}
              onLocaleChange={changeLocale}
              onNavigate={navigateToScreen}
              onOpenPopup={openPopup}
              onClosePopup={closePopup}
            />
          </div>
        </section>
        {!activePopupIsWidget && (
          <RuntimePopupDialog
            popupScreenId={activePopupId}
            projectId={project.id}
            locale={runtimeLocale}
            languages={languages}
            translations={translations}
            values={tagValues}
            onLocaleChange={changeLocale}
            onNavigate={navigateToScreen}
            onOpenPopup={openPopup}
            onClose={closePopup}
            screens={snapshot.screens}
            widgetsByScreen={snapshot.widgetsByScreen}
          />
        )}
      </main>
    </RuntimeCodeContext.Provider>
  )
}
