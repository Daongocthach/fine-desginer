import { useEffect, useMemo, useState } from 'react'
import { ExternalLink, Maximize2 } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/features/auth/use-auth'
import { useProjectLanguages, useProjectTranslations } from '@/features/projects/use-project-localization'
import { useTagValues } from '@/features/designer/hooks/use-tag-values'
import { useProject } from '@/features/projects/use-projects'
import { useScreen } from '@/features/screens/use-screens'
import WidgetRenderer from '@/features/widgets/common/WidgetRenderer'
import { useScreenWidgets } from '@/features/widgets/use-widgets'
import { localizeWidgets, localeStorageKey, resolveConfiguredLocale } from '@/utils/project-localization'
import { storage } from '@/utils/storage'

export default function RuntimePage() {
  const { user } = useAuth()
  const { projectId, screenId } = useParams<{ projectId: string; screenId?: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const projectQuery = useProject(projectId)
  const languagesQuery = useProjectLanguages(projectId)
  const translationsQuery = useProjectTranslations(projectId)
  const { refetch: refetchProject } = projectQuery
  const project = projectQuery.data
  const activeScreenId = screenId || project?.defaultScreenId || undefined
  const screenQuery = useScreen(activeScreenId)
  const widgetsQuery = useScreenWidgets(activeScreenId)
  const liveEnabled = Boolean(project?.publishedAt && project.status === 'RUNNING')
  const tagValuesQuery = useTagValues(projectId, 'live', liveEnabled, 'runtime')
  const screen = screenQuery.data
  const canonicalWidgets = useMemo(() => widgetsQuery.data ?? [], [widgetsQuery.data])
  const languages = useMemo(() => languagesQuery.data ?? [], [languagesQuery.data])
  const translations = useMemo(() => translationsQuery.data ?? [], [translationsQuery.data])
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
  const tagValues = tagValuesQuery.data?.values ?? {}
  const readings = Object.values(tagValues)
  const partialErrors = tagValuesQuery.data?.errors ?? []
  const [runtimeNow, setRuntimeNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setRuntimeNow(Date.now()), 1_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => void refetchProject(), 2_000)
    return () => window.clearInterval(timer)
  }, [refetchProject])

  const hasBadQuality = readings.some((reading) => !reading.quality.toUpperCase().startsWith('GOOD'))
  const hasStaleValues = readings.some((reading) => runtimeNow - Date.parse(reading.timestamp) > 5_000)
  const runtimeDegraded = Boolean(tagValuesQuery.error || partialErrors.length || hasBadQuality || hasStaleValues)
  const loadError =
    projectQuery.error ?? screenQuery.error ?? widgetsQuery.error ?? languagesQuery.error ?? translationsQuery.error

  if (loadError) {
    return (
      <main className="grid h-screen place-items-center bg-background p-6 text-center text-destructive">
        {loadError instanceof Error ? loadError.message : 'Không thể tải chế độ xuất bản.'}
      </main>
    )
  }
  if (!project || languagesQuery.isLoading || translationsQuery.isLoading) {
    return (
      <main className="grid h-screen place-items-center bg-background text-muted-foreground">
        Đang tải bản xuất bản…
      </main>
    )
  }
  if (!project.publishedAt) {
    return (
      <main className="grid h-screen place-items-center bg-background p-6">
        <section className="max-w-md rounded-md border bg-card p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold">Dự án chưa được xuất bản</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Xuất bản dự án từ danh sách dự án trước khi mở chế độ runtime.
          </p>
          <Button asChild className="mt-5">
            <Link to="/projects">Quay lại dự án</Link>
          </Button>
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

  const runtimeStatus =
    project.status !== 'RUNNING'
      ? 'Đã dừng'
      : runtimeDegraded
        ? 'Dữ liệu gián đoạn'
        : tagValuesQuery.isFetching
          ? 'Đang kết nối…'
          : readings.length
            ? 'Dữ liệu live'
            : 'Chưa có dữ liệu'

  return (
    <main className="flex h-screen h-dvh flex-col overflow-hidden bg-background text-foreground">
      <header className="flex h-[calc(3rem+env(safe-area-inset-top,0px))] shrink-0 items-center gap-3 border-b bg-card px-4 pt-[env(safe-area-inset-top,0px)]">
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-sm">
            {project.name} · {screen.name}
          </strong>
          <span className="text-[11px] text-muted-foreground">
            Bản đã xuất bản lúc {new Date(project.publishedAt).toLocaleString(runtimeLocale)}
          </span>
        </div>
        {runtimeLocale && languages.length > 0 && (
          <Select
            value={runtimeLocale}
            onValueChange={(locale) => {
              if (projectId) storage.set(localeStorageKey(projectId), locale)
              const next = new URLSearchParams(searchParams)
              next.set('lang', locale)
              setSearchParams(next)
            }}
          >
            <SelectTrigger className="h-9 w-40 text-xs" aria-label="Ngôn ngữ runtime">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {languages.map((language) => (
                <SelectItem key={language.locale} value={language.locale}>
                  {language.displayName} ({language.locale})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Badge variant={project.status !== 'RUNNING' ? 'offline' : runtimeDegraded ? 'destructive' : 'active'}>
          {runtimeStatus}
        </Badge>
        {(user?.role === 'ADMIN' || user?.permissions?.includes('designer.access')) && (
          <Button asChild type="button" variant="ghost" size="icon" aria-label="Mở Designer" title="Mở Designer">
            <Link to={`/designer/${screen.id}`}>
              <ExternalLink size={17} />
            </Link>
          </Button>
        )}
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
            className="relative shrink-0 overflow-hidden border shadow-2xl"
            style={{ width: screen.width, height: screen.height, backgroundColor: screen.background || '#ffffff' }}
          >
            {widgets.map((widget) => (
              <div
                key={widget.id}
                style={{
                  position: 'absolute',
                  left: widget.x,
                  top: widget.y,
                  width: widget.width,
                  height: widget.height,
                  transform: `rotate(${widget.rotation}deg)`,
                  zIndex: widget.zIndex,
                }}
              >
                <WidgetRenderer
                  projectId={screen.projectId}
                  runtime
                  locale={runtimeLocale}
                  projectLanguages={languages}
                  onLocaleChange={(locale) => {
                    if (projectId) storage.set(localeStorageKey(projectId), locale)
                    const next = new URLSearchParams(searchParams)
                    next.set('lang', locale)
                    setSearchParams(next)
                  }}
                  widget={widget}
                  values={tagValues}
                  onNavigate={(targetScreenId) =>
                    navigate(
                      `/runtime/${project.id}/${targetScreenId}${runtimeLocale ? `?lang=${encodeURIComponent(runtimeLocale)}` : ''}`,
                    )
                  }
                />
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  )
}
