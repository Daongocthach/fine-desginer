import { useTranslation } from 'react-i18next'
import { Magnet, Maximize2, Minus, Plus, Ruler } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { MAX_ZOOM, MIN_ZOOM } from '../constants'
import type { DesignerCommands } from '../hooks/useDesignerCommands'
import { formatShortcut } from '../utils/shortcut.utils'

interface CanvasStatusBarProps {
  screen: { width: number; height: number } | null | undefined
  gridSize: number
  widgetCount: number
  zoom: number
  smartGuides: boolean
  showRulers: boolean
  onSmartGuidesChange: (enabled: boolean) => void
  onRulersChange: (shown: boolean) => void
  onFitToWindow: () => void
  onZoomChange: (zoom: number) => void
  commands?: DesignerCommands
  /** Runtime preview: shows how many tags are forced by the simulator. */
  forcedCount?: number
  onReleaseForced?: () => void
}

/** Footer under the canvas: screen size, guide/ruler toggles, fit to window and zoom. */
export function CanvasStatusBar({
  screen,
  gridSize,
  widgetCount,
  zoom,
  smartGuides,
  showRulers,
  onSmartGuidesChange,
  onRulersChange,
  onFitToWindow,
  onZoomChange,
  commands,
  forcedCount = 0,
  onReleaseForced,
}: CanvasStatusBarProps) {
  const { t } = useTranslation()
  return (
    <footer className="flex h-[calc(2.25rem+env(safe-area-inset-bottom,0px))] shrink-0 items-center justify-between gap-2 border-t border-border bg-background px-4 pb-[env(safe-area-inset-bottom,0px)] text-2xs text-muted-foreground">
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate">
          {screen ? `${screen.width} × ${screen.height}` : '—'} · {t('designer.canvas.gridSize', { size: gridSize })}
          {widgetCount > 0 && ` · ${t('designer.tools.widgetCount', { count: widgetCount })}`}
        </span>
        <Button
          type="button"
          variant={smartGuides ? 'secondary' : 'ghost'}
          size="sm"
          aria-pressed={smartGuides}
          onClick={() => onSmartGuidesChange(!smartGuides)}
          className="h-6 gap-1 px-2 text-2xs font-medium"
          title={t('designer.canvas.smartGuidesToggle')}
        >
          <Magnet size={12} />
          <span>{smartGuides ? t('designer.canvas.smartGuidesOn') : t('designer.canvas.smartGuidesOff')}</span>
        </Button>
        {forcedCount > 0 && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onReleaseForced}
            className="h-6 gap-1 px-2 text-2xs font-medium text-warning"
            title={t('designer.binding.releaseAllForced')}
          >
            {t('designer.binding.forcedCount', { count: forcedCount })}
          </Button>
        )}
        <Button
          type="button"
          variant={showRulers ? 'secondary' : 'ghost'}
          size="sm"
          aria-pressed={showRulers}
          onClick={() => onRulersChange(!showRulers)}
          className="h-6 gap-1 px-2 text-2xs font-medium"
          title={t('designer.tools.rulersToggle')}
        >
          <Ruler size={12} />
          <span>{t('designer.tools.rulers')}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onFitToWindow}
          disabled={!screen}
          className="h-6 gap-1 px-2 text-2xs font-medium"
          title={`${t('designer.canvas.fitToWindow')} (${formatShortcut(['shift', '1'])})`}
        >
          <Maximize2 size={12} />
          <span>{t('designer.canvas.fitToWindow')}</span>
        </Button>
      </div>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          aria-label={t('designer.zoomOut')}
          title={`${t('designer.zoomOut')} (${formatShortcut(['mod', '−'])})`}
          disabled={zoom <= MIN_ZOOM}
          onClick={() => (commands ? commands.zoomOut() : onZoomChange(zoom - 0.25))}
        >
          <Minus size={13} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 w-12 px-1 font-mono text-2xs font-medium text-foreground"
          aria-label={t('designer.shortcuts.zoomReset')}
          title={`${t('designer.shortcuts.zoomReset')} (${formatShortcut(['mod', '0'])})`}
          onClick={() => onZoomChange(1)}
        >
          {Math.round(zoom * 100)}%
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          aria-label={t('designer.zoomIn')}
          title={`${t('designer.zoomIn')} (${formatShortcut(['mod', '+'])})`}
          disabled={zoom >= MAX_ZOOM}
          onClick={() => (commands ? commands.zoomIn() : onZoomChange(zoom + 0.25))}
        >
          <Plus size={13} />
        </Button>
      </div>
    </footer>
  )
}
