import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Maximize2 } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { boundTagIds, type TagValueSnapshot } from '@/features/designer/binding-values'
import { useTagValues } from '@/features/designer/hooks/use-tag-values'
import { useScreen } from '@/features/screens/use-screens'
import RuntimePopupDialog from '@/features/screens/components/RuntimePopupDialog'
import { useProjectLanguages, useProjectTranslations } from '@/features/projects/use-project-localization'
import RuntimeWidgetCanvas from '@/features/widgets/common/RuntimeWidgetCanvas'
import { useScreenWidgets } from '@/features/widgets/use-widgets'
import { localizeWidgets, resolveConfiguredLocale } from '@/utils/project-localization'

const NO_VALUES: TagValueSnapshot = {}
const NO_POPUPS: string[] = []

export default function PreviewPage() {
  const { screenId } = useParams<{ screenId: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const screenQuery = useScreen(screenId)
  const widgetsQuery = useScreenWidgets(screenId)
  const languagesQuery = useProjectLanguages(screenQuery.data?.projectId)
  const translationsQuery = useProjectTranslations(screenQuery.data?.projectId)
  const screen = screenQuery.data
  const canonicalWidgets = useMemo(() => widgetsQuery.data ?? [], [widgetsQuery.data])
  const languages = useMemo(() => languagesQuery.data ?? [], [languagesQuery.data])
  const translations = useMemo(() => translationsQuery.data ?? [], [translationsQuery.data])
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
  const [runtimeNow, setRuntimeNow] = useState(() => Date.now())
  const popupOwnerId = screenId ?? ''
  const [popupState, setPopupState] = useState<{ ownerId: string; ids: string[] }>({
    ownerId: popupOwnerId,
    ids: [],
  })
  const popupStack = popupState.ownerId === popupOwnerId ? popupState.ids : NO_POPUPS
  const activePopupId = popupStack.at(-1)
  const activePopupIsWidget = widgets.some(
    (widget) => widget.id === activePopupId && widget.type.toUpperCase() === 'POPUP',
  )
  // Same query as RuntimePopupDialog, so the popup widgets are fetched once.
  const popupWidgetsQuery = useScreenWidgets(activePopupIsWidget ? undefined : activePopupId)
  const visibleTagIds = useMemo(
    () => boundTagIds(canonicalWidgets, activePopupIsWidget ? undefined : popupWidgetsQuery.data),
    [activePopupIsWidget, canonicalWidgets, popupWidgetsQuery.data],
  )
  const tagValuesQuery = useTagValues(screen?.projectId, 'live', true, 'designer', visibleTagIds)
  const tagValues = tagValuesQuery.data?.values ?? NO_VALUES
  const runtimeError = tagValuesQuery.error
  const partialErrors = tagValuesQuery.data?.errors ?? []
  const readings = Object.values(tagValues)

  // Stable callbacks, so memoized widgets are not re-rendered by every poll or clock tick.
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
  const navigateToScreen = useCallback(
    (targetScreenId: string) => {
      setPopupState({ ownerId: popupOwnerId, ids: [] })
      navigate(`/preview/${targetScreenId}${previewLocale ? `?lang=${encodeURIComponent(previewLocale)}` : ''}`)
    },
    [navigate, popupOwnerId, previewLocale],
  )
  const changeLocale = useCallback(
    (locale: string) => {
      const next = new URLSearchParams(searchParams)
      next.set('lang', locale)
      setSearchParams(next)
    },
    [searchParams, setSearchParams],
  )

  useEffect(() => {
    const timer = window.setInterval(() => setRuntimeNow(Date.now()), 1_000)
    return () => window.clearInterval(timer)
  }, [])

  const hasBadQuality = readings.some((reading) => !reading.quality.toUpperCase().startsWith('GOOD'))
  const hasStaleValues = readings.some((reading) => runtimeNow - Date.parse(reading.timestamp) > 5_000)
  const runtimeDegraded = Boolean(runtimeError || partialErrors.length || hasBadQuality || hasStaleValues)

  if (error)
    return (
      <main className="grid h-screen place-items-center bg-background text-destructive">
        {error instanceof Error ? error.message : 'Không thể tải bản xem trước.'}
      </main>
    )
  if (!screen || languagesQuery.isLoading || translationsQuery.isLoading)
    return (
      <main className="grid h-screen place-items-center bg-background text-muted-foreground">Đang tải preview…</main>
    )

  return (
    <main className="flex h-screen h-dvh max-h-dvh flex-col overflow-hidden bg-background text-foreground">
      <header className="flex h-[calc(3rem+env(safe-area-inset-top,0px))] shrink-0 items-center gap-3 border-b border-border bg-card px-4 pt-[env(safe-area-inset-top,0px)] text-card-foreground">
        <Button asChild variant="ghost" size="icon" aria-label="Quay lại Designer" title="Quay lại Designer">
          <Link to={`/designer/${screen.id}`}>
            <ArrowLeft size={18} />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-sm text-foreground">{screen.name}</strong>
          <span className="text-[11px] text-muted-foreground">Bản thiết kế đã lưu</span>
        </div>
        <Badge
          variant={
            runtimeDegraded
              ? 'destructive'
              : tagValuesQuery.isFetching || readings.length === 0
                ? 'secondary'
                : 'active'
          }
          title={
            runtimeError instanceof Error
              ? runtimeError.message
              : partialErrors.length
                ? partialErrors.map((item) => item.message).join('\n')
                : hasBadQuality
                  ? 'Một hoặc nhiều tag có quality không tốt.'
                  : hasStaleValues
                    ? 'Dữ liệu đã quá 5 giây chưa được cập nhật.'
                    : undefined
          }
        >
          {runtimeDegraded
            ? hasStaleValues
              ? 'Dữ liệu cũ'
              : hasBadQuality
                ? 'Quality không tốt'
                : 'Dữ liệu gián đoạn'
            : tagValuesQuery.isFetching
              ? 'Đang kết nối…'
              : readings.length
                ? 'Dữ liệu live'
                : 'Chưa có dữ liệu live'}
        </Badge>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Toàn màn hình"
          title="Toàn màn hình"
          onClick={() => void document.documentElement.requestFullscreen?.()}
        >
          <Maximize2 size={17} />
        </Button>
      </header>
      <section className="flex-1 overflow-auto p-6 pb-[max(1.5rem,calc(1.5rem+env(safe-area-inset-bottom,0px)))]">
        <div className="flex min-h-full min-w-full items-center justify-center">
          <div
            className="relative shrink-0 overflow-hidden border border-border shadow-2xl"
            style={{ width: screen.width, height: screen.height, backgroundColor: screen.background || '#ffffff' }}
          >
            <RuntimeWidgetCanvas
              widgets={widgets}
              width={screen.width}
              height={screen.height}
              projectId={screen.projectId}
              locale={previewLocale}
              projectLanguages={languages}
              values={tagValues}
              popupStack={popupStack}
              onLocaleChange={changeLocale}
              onNavigate={navigateToScreen}
              onOpenPopup={openPopup}
              onClosePopup={closePopup}
            />
          </div>
        </div>
      </section>
      {!activePopupIsWidget && (
        <RuntimePopupDialog
          popupScreenId={activePopupId}
          projectId={screen.projectId}
          locale={previewLocale}
          languages={languages}
          translations={translations}
          values={tagValues}
          onLocaleChange={changeLocale}
          onNavigate={navigateToScreen}
          onOpenPopup={openPopup}
          onClose={closePopup}
        />
      )}
    </main>
  )
}
