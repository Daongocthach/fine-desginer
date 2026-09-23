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
  const tagValuesQuery = useTagValues(screenQuery.data?.projectId)
  const screen = screenQuery.data
  const widgets = widgetsQuery.data ?? []
  const tagValues = tagValuesQuery.data?.values ?? {}
  const error = screenQuery.error ?? widgetsQuery.error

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
        <button type="button" aria-label="Toàn màn hình" className="rounded p-1.5 hover:bg-muted">
          <Maximize2 size={17} />
        </button>
      </header>
      <section className="flex-1 overflow-auto p-6">
        <div className="flex min-h-full min-w-full items-center justify-center">
          <div
            className="relative shrink-0 overflow-hidden border border-border shadow-2xl"
            style={{ width: screen.width, height: screen.height, backgroundColor: screen.background ?? '#0B1220' }}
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
