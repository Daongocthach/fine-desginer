import { useEffect, useState } from 'react'
import { ArrowLeft, Maximize2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import WidgetRenderer from '@/features/widgets/common/WidgetRenderer'
import { useTagValues } from '@/features/designer/hooks/use-tag-values'
import { useScreen } from '@/features/screens/use-screens'
import { useScreenWidgets } from '@/features/widgets/use-widgets'

export default function PreviewPage() {
  const { screenId } = useParams<{ screenId: string }>()
  const navigate = useNavigate()
  const screenQuery = useScreen(screenId)
  const widgetsQuery = useScreenWidgets(screenId)
  const tagValuesQuery = useTagValues(screenQuery.data?.projectId, 'live')
  const screen = screenQuery.data
  const widgets = widgetsQuery.data ?? []
  const tagValues = tagValuesQuery.data?.values ?? {}
  const error = screenQuery.error ?? widgetsQuery.error
  const runtimeError = tagValuesQuery.error
  const partialErrors = tagValuesQuery.data?.errors ?? []
  const readings = Object.values(tagValues)
  const [runtimeNow, setRuntimeNow] = useState(() => Date.now())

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
  if (!screen)
    return (
      <main className="grid h-screen place-items-center bg-background text-muted-foreground">Đang tải preview…</main>
    )

  return (
    <main className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-card px-4 text-card-foreground">
        <Link to={`/designer/${screen.id}`} aria-label="Quay lại Designer" className="rounded p-1.5 hover:bg-muted">
          <ArrowLeft size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-sm text-foreground">{screen.name}</strong>
          <span className="text-[11px] text-muted-foreground">Bản thiết kế đã lưu</span>
        </div>
        <span
          className={
            runtimeDegraded
              ? 'rounded-md bg-destructive/10 px-2 py-1 text-xs text-destructive'
              : tagValuesQuery.isFetching || readings.length === 0
                ? 'rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground'
                : 'rounded-md bg-emerald-500/10 px-2 py-1 text-xs text-emerald-700 dark:text-emerald-300'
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
        </span>
        <button type="button" aria-label="Toàn màn hình" className="rounded p-1.5 hover:bg-muted">
          <Maximize2 size={17} />
        </button>
      </header>
      <section className="flex-1 overflow-auto p-6">
        <div className="flex min-h-full min-w-full items-center justify-center">
          <div
            className="relative shrink-0 overflow-hidden border border-border shadow-2xl"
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
                  widget={widget}
                  values={tagValues}
                  onNavigate={(targetScreenId) => navigate(`/preview/${targetScreenId}`)}
                />
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  )
}
