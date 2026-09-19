import { useEffect, useState } from 'react'
import { ArrowLeft, Maximize2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { screensApi } from '@/api/screens.api'
import { widgetsApi } from '@/api/widgets.api'
import { tagValuesApi } from '@/api/tag-values.api'
import WidgetRenderer from '@/features/widgets/common/WidgetRenderer'
import type { TagValueSnapshot } from '@/features/designer/binding-values'
import type { DesignerWidget } from '@/features/designer/designer.types'
import type { Screen } from '@/features/screens/screen.types'

export default function PreviewPage() {
  const { screenId } = useParams<{ screenId: string }>()
  const navigate = useNavigate()
  const [screen, setScreen] = useState<Screen | null>(null)
  const [widgets, setWidgets] = useState<DesignerWidget[]>([])
  const [tagValues, setTagValues] = useState<TagValueSnapshot>({})
  const [error, setError] = useState('')

  useEffect(() => {
    if (!screenId) return
    let active = true
    let timer: number | undefined
    Promise.all([screensApi.get(screenId), widgetsApi.listByScreen(screenId)])
      .then(([nextScreen, nextWidgets]) => {
        if (!active) return
        setScreen(nextScreen)
        setWidgets(nextWidgets)
        const refresh = () =>
          tagValuesApi
            .snapshot(nextScreen.projectId, 'simulator')
            .then((snapshot) => active && setTagValues(snapshot.values ?? {}))
            .catch(() => active && setTagValues({}))
        void refresh()
        timer = window.setInterval(() => void refresh(), 1000)
      })
      .catch((requestError) =>
        setError(requestError instanceof Error ? requestError.message : 'Không thể tải bản xem trước.'),
      )
    return () => {
      active = false
      if (timer !== undefined) window.clearInterval(timer)
    }
  }, [screenId])

  if (error) return <main className="grid h-screen place-items-center bg-background text-destructive">{error}</main>
  if (!screen)
    return <main className="grid h-screen place-items-center bg-background text-muted-foreground">Đang tải preview…</main>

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
