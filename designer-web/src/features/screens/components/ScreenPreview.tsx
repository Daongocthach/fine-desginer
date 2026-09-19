import { useState, useEffect, useRef, useCallback } from 'react'
import { Maximize2, Minimize2, RefreshCw, ExternalLink, Layers, AlertCircle, Loader2 } from 'lucide-react'
import type { Screen } from '../screen.types'
import type { DesignerWidget } from '@/features/designer/designer.types'
import { widgetsApi } from '@/api/widgets.api'
import WidgetRenderer from '@/features/widgets/common/WidgetRenderer'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export interface ScreenPreviewProps {
  screen: Screen | null
  scaleMode?: 'fit' | '100' | '75' | '50'
  onScaleChange?: (scale: 'fit' | '100' | '75' | '50') => void
  showControls?: boolean
  className?: string
  onOpenDesigner?: (screen: Screen) => void
}

export default function ScreenPreview({
  screen,
  scaleMode = 'fit',
  onScaleChange,
  showControls = true,
  className = '',
  onOpenDesigner,
}: ScreenPreviewProps) {
  const [currentScale, setCurrentScale] = useState<'fit' | '100' | '75' | '50'>(scaleMode)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [widgets, setWidgets] = useState<DesignerWidget[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const containerRef = useRef<HTMLDivElement>(null)
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 })

  const screenWidth = screen?.width || 1920
  const screenHeight = screen?.height || 1080
  const screenBg = screen?.background || '#0B1220'

  // Fetch widgets from DB when screen changes
  const fetchWidgets = useCallback(async (screenId: string) => {
    setLoading(true)
    setError('')
    try {
      const data = await widgetsApi.listByScreen(screenId)
      setWidgets(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách widgets.')
      setWidgets([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!screen?.id) {
      const timer = window.setTimeout(() => {
        setWidgets([])
      }, 0)
      return () => window.clearTimeout(timer)
    }

    let isCurrent = true
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError('')

      widgetsApi
        .listByScreen(screen.id)
        .then((data) => {
          if (isCurrent) setWidgets(data)
        })
        .catch((err) => {
          if (isCurrent) {
            setError(err instanceof Error ? err.message : 'Không thể tải danh sách widgets.')
            setWidgets([])
          }
        })
        .finally(() => {
          if (isCurrent) setLoading(false)
        })
    }, 0)

    return () => {
      isCurrent = false
      window.clearTimeout(timer)
    }
  }, [screen?.id])

  // Track container dimensions for dynamic scaling
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const updateSize = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0) {
        setContainerSize({ width: rect.width, height: rect.height })
      }
    }

    updateSize()
    const observer = new ResizeObserver(() => updateSize())
    observer.observe(el)

    return () => observer.disconnect()
  }, [])

  const handleScaleSelect = (val: 'fit' | '100' | '75' | '50') => {
    setCurrentScale(val)
    onScaleChange?.(val)
  }

  // Calculate actual scale factor
  const calculateScale = (): number => {
    if (currentScale === '100') return 1
    if (currentScale === '75') return 0.75
    if (currentScale === '50') return 0.5

    // 'fit' mode
    if (containerSize.width <= 0) return 0.25
    return Math.min(containerSize.width / screenWidth, 1)
  }

  const scale = calculateScale()

  if (!screen) {
    return (
      <div className="flex h-48 w-full items-center justify-center rounded-xl border border-border bg-muted/40 text-xs text-muted-foreground">
        Chưa có màn hình được chọn.
      </div>
    )
  }

  return (
    <div
      className={`flex flex-col rounded-xl overflow-hidden border border-border bg-card shadow-sm ${className}`}
    >
      {/* Top Preview Toolbar */}
      {showControls && (
        <div className="flex items-center justify-between px-3.5 py-2 bg-muted/30 border-b border-border text-xs shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-foreground">Preview DB</span>
            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground border border-border">
              {screenWidth}×{screenHeight}
            </span>
            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-600 border border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/30">
              {widgets.length} widgets
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              onClick={() => void fetchWidgets(screen.id)}
              disabled={loading}
              title="Làm mới từ DB"
              aria-label="Làm mới từ DB"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin text-blue-500' : ''} />
            </Button>

            <div className="w-[125px]">
              <Select
                value={currentScale}
                onValueChange={(val) => handleScaleSelect(val as 'fit' | '100' | '75' | '50')}
              >
                <SelectTrigger className="h-7 text-xs bg-white border-slate-200 text-slate-900 dark:bg-[#080e1a] dark:border-slate-700/80 dark:text-slate-100">
                  <SelectValue placeholder="Fit to screen" />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  <SelectItem value="fit">Fit to screen</SelectItem>
                  <SelectItem value="100">100%</SelectItem>
                  <SelectItem value="75">75%</SelectItem>
                  <SelectItem value="50">50%</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              onClick={() => setIsFullscreen(true)}
              title="Xem toàn màn hình"
              aria-label="Xem toàn màn hình"
            >
              <Maximize2 size={13} />
            </Button>
          </div>
        </div>
      )}

      {/* Main Canvas Viewport */}
      <div
        ref={containerRef}
        className={`relative w-full ${
          currentScale === 'fit' ? 'overflow-hidden flex items-center justify-center' : 'overflow-auto'
        } bg-slate-900 p-3 select-none`}
        style={{
          minHeight: 220,
          aspectRatio: currentScale === 'fit' ? `${screenWidth} / ${screenHeight}` : undefined,
        }}
      >
        {/* Scaled Canvas Container */}
        <div
          style={{
            width: screenWidth * scale,
            height: screenHeight * scale,
            flexShrink: 0,
            position: 'relative',
          }}
        >
          <div
            style={{
              width: screenWidth,
              height: screenHeight,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              backgroundColor: screenBg,
              backgroundImage:
                'linear-gradient(to right, #1e293b26 1px, transparent 1px), linear-gradient(to bottom, #1e293b26 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
            className="absolute left-0 top-0 overflow-hidden rounded-md border border-slate-800 shadow-2xl"
          >
            {/* Render Widgets from DB */}
            {widgets.map((widget) => {
              if (widget.visible === false) return null
              return (
                <div
                  key={widget.id}
                  style={{
                    position: 'absolute',
                    left: widget.x,
                    top: widget.y,
                    width: widget.width,
                    height: widget.height,
                    transform: widget.rotation ? `rotate(${widget.rotation}deg)` : undefined,
                    zIndex: widget.zIndex,
                    pointerEvents: 'none',
                  }}
                >
                  <WidgetRenderer widget={widget} />
                </div>
              )
            })}

            {/* Empty State inside Canvas */}
            {!loading && widgets.length === 0 && !error && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6">
                <div className="w-16 h-16 rounded-2xl bg-slate-800/60 border border-slate-700/60 flex items-center justify-center text-slate-400 mb-3">
                  <Layers size={28} />
                </div>
                <h4 className="text-base font-semibold text-slate-200">Màn hình chưa có widget nào</h4>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  Chưa có linh kiện HMI được lưu trong cơ sở dữ liệu cho màn hình này ({screenWidth}×{screenHeight} px).
                </p>
                {onOpenDesigner && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onOpenDesigner(screen)}
                    className="mt-4 gap-1.5 h-8 text-xs bg-blue-600 hover:bg-blue-500 text-white font-medium"
                  >
                    <ExternalLink size={13} />
                    <span>Mở Designer để thiết kế</span>
                  </Button>
                )}
              </div>
            )}

            {/* Error Message inside Canvas */}
            {error && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-rose-950/20">
                <AlertCircle size={32} className="text-rose-400 mb-2" />
                <p className="text-xs font-semibold text-rose-300">{error}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void fetchWidgets(screen.id)}
                  className="mt-3 h-7 text-xs border-rose-800 text-rose-200 hover:bg-rose-900/40"
                >
                  Thử lại
                </Button>
              </div>
            )}

            {/* Loading Overlay */}
            {loading && (
              <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs flex flex-col items-center justify-center text-slate-300 z-50">
                <Loader2 size={24} className="animate-spin text-blue-500 mb-2" />
                <span className="text-xs font-medium">Đang tải cấu hình màn hình từ database...</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen Preview Modal */}
      <Dialog open={isFullscreen} onOpenChange={setIsFullscreen}>
        <DialogContent className="max-w-6xl border-border bg-popover p-6 text-popover-foreground max-h-[92vh] flex flex-col">
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center justify-between text-base">
              <div className="flex items-center gap-2">
                <span>Bản xem trước: {screen.name}</span>
                <span className="rounded bg-secondary px-2 py-0.5 text-xs font-mono text-muted-foreground border border-border">
                  {screenWidth} × {screenHeight}
                </span>
                <span className="rounded bg-blue-500/10 px-2 py-0.5 text-xs font-medium text-blue-500 dark:text-blue-400 border border-blue-500/30">
                  {widgets.length} widgets
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsFullscreen(false)}
                className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <Minimize2 size={14} /> Thu nhỏ
              </Button>
            </DialogTitle>
          </DialogHeader>

          <div className="mt-4 flex-1 min-h-0 overflow-auto rounded-xl border border-border bg-muted/20 p-4 flex items-center justify-center">
            <FullscreenCanvas
              screen={screen}
              widgets={widgets}
              screenWidth={screenWidth}
              screenHeight={screenHeight}
              screenBg={screenBg}
              onOpenDesigner={onOpenDesigner}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function FullscreenCanvas({
  screen,
  widgets,
  screenWidth,
  screenHeight,
  screenBg,
  onOpenDesigner,
}: {
  screen: Screen
  widgets: DesignerWidget[]
  screenWidth: number
  screenHeight: number
  screenBg: string
  onOpenDesigner?: (screen: Screen) => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.5)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const update = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        const scaleX = (rect.width - 32) / screenWidth
        const scaleY = (rect.height - 32) / screenHeight
        setScale(Math.min(scaleX, scaleY, 1))
      }
    }

    update()
    const observer = new ResizeObserver(() => update())
    observer.observe(el)
    return () => observer.disconnect()
  }, [screenWidth, screenHeight])

  return (
    <div ref={containerRef} className="w-full h-full min-h-[480px] flex items-center justify-center overflow-hidden">
      <div
        style={{
          width: screenWidth * scale,
          height: screenHeight * scale,
          position: 'relative',
        }}
      >
        <div
          style={{
            width: screenWidth,
            height: screenHeight,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            backgroundColor: screenBg,
            backgroundImage:
              'linear-gradient(to right, #1e293b26 1px, transparent 1px), linear-gradient(to bottom, #1e293b26 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
          className="absolute left-0 top-0 overflow-hidden rounded-lg border border-slate-700 shadow-2xl"
        >
          {widgets.map((widget) => {
            if (widget.visible === false) return null
            return (
              <div
                key={widget.id}
                style={{
                  position: 'absolute',
                  left: widget.x,
                  top: widget.y,
                  width: widget.width,
                  height: widget.height,
                  transform: widget.rotation ? `rotate(${widget.rotation}deg)` : undefined,
                  zIndex: widget.zIndex,
                }}
              >
                <WidgetRenderer widget={widget} />
              </div>
            )
          })}

          {widgets.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-8">
              <Layers size={40} className="text-slate-600 mb-3" />
              <h4 className="text-lg font-semibold text-slate-300">Màn hình chưa có widget nào</h4>
              <p className="text-sm text-slate-500 mt-1">
                Kích thước: {screenWidth} × {screenHeight} px
              </p>
              {onOpenDesigner && (
                <Button
                  type="button"
                  onClick={() => onOpenDesigner(screen)}
                  className="mt-4 gap-2 text-xs bg-blue-600 hover:bg-blue-500 text-white"
                >
                  <ExternalLink size={14} />
                  <span>Mở Designer để thiết kế</span>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
