import { useTranslation } from 'react-i18next'
import { Magnet, Maximize2, Minus, Plus, Ruler } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Label } from '@/common/components/ui/label'
import { Separator } from '@/common/components/ui/separator'
import { Switch } from '@/common/components/ui/switch'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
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

/** Footer under the canvas: screen size, guide/ruler switches, zoom and fit to window. */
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
  // Phones: the tab bar under the canvas pads the bottom safe area instead.
  return (
    <footer className="flex h-[calc(3.5rem+env(safe-area-inset-bottom,0px))] shrink-0 items-center justify-between gap-3 border-t border-border bg-field-hover px-5 pb-[env(safe-area-inset-bottom,0px)] text-xs text-muted-foreground max-md:h-9 max-md:px-2 max-md:pb-0 max-md:text-2xs">
      <div className="flex min-w-0 items-center gap-5">
        <span className="flex min-w-0 items-center gap-3 truncate">
          <span>{screen ? `${screen.width} × ${screen.height}` : '—'}</span>
          <Separator orientation="vertical" className="h-4" />
          <span>{t('designer.canvas.gridSize', { size: gridSize })}</span>
          {widgetCount > 0 && (
            <>
              <Separator orientation="vertical" className="h-4" />
              <span>{t('designer.tools.widgetCount', { count: widgetCount })}</span>
            </>
          )}
        </span>
        <SimpleTooltip content={t('designer.canvas.smartGuidesToggle')}>
          <Label className="flex shrink-0 items-center gap-2 text-[length:inherit] font-normal text-foreground/80 max-md:hidden">
            <Magnet size={15} className="text-muted-foreground" aria-hidden="true" />
            {t('designer.canvas.smartGuides')}
            <Switch size="sm" checked={smartGuides} onCheckedChange={onSmartGuidesChange} />
          </Label>
        </SimpleTooltip>
        <SimpleTooltip content={t('designer.tools.rulersToggle')}>
          <Label className="flex shrink-0 items-center gap-2 text-[length:inherit] font-normal text-foreground/80 max-md:hidden">
            <Ruler size={15} className="text-muted-foreground" aria-hidden="true" />
            {t('designer.tools.rulers')}
            <Switch size="sm" checked={showRulers} onCheckedChange={onRulersChange} />
          </Label>
        </SimpleTooltip>
        {forcedCount > 0 && (
          <SimpleTooltip content={t('designer.binding.releaseAllForced')}>
            <Button
              type="button"
              variant="secondary"
              size="xs"
              onClick={onReleaseForced}
              className="text-2xs text-warning"
            >
              {t('designer.binding.forcedCount', { count: forcedCount })}
            </Button>
          </SimpleTooltip>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <div className="flex h-9 items-center rounded-lg border border-border bg-card max-md:h-7">
          <SimpleTooltip content={`${t('designer.zoomOut')} (${formatShortcut(['mod', '−'])})`}>
            <span className="inline-flex">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="rounded-r-none max-md:size-7"
                aria-label={t('designer.zoomOut')}
                disabled={zoom <= MIN_ZOOM}
                onClick={() => (commands ? commands.zoomOut() : onZoomChange(zoom - 0.25))}
              >
                <Minus size={16} />
              </Button>
            </span>
          </SimpleTooltip>
          <SimpleTooltip content={`${t('designer.shortcuts.zoomReset')} (${formatShortcut(['mod', '0'])})`}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-full w-16 rounded-none px-1 text-sm font-semibold tabular-nums text-foreground"
              aria-label={t('designer.shortcuts.zoomReset')}
              onClick={() => onZoomChange(1)}
            >
              {Math.round(zoom * 100)}%
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content={`${t('designer.zoomIn')} (${formatShortcut(['mod', '+'])})`}>
            <span className="inline-flex">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="rounded-l-none max-md:size-7"
                aria-label={t('designer.zoomIn')}
                disabled={zoom >= MAX_ZOOM}
                onClick={() => (commands ? commands.zoomIn() : onZoomChange(zoom + 0.25))}
              >
                <Plus size={16} />
              </Button>
            </span>
          </SimpleTooltip>
        </div>
        <SimpleTooltip content={`${t('designer.canvas.fitToWindow')} (${formatShortcut(['shift', '1'])})`}>
          <span className="inline-flex">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="max-md:size-7"
              onClick={onFitToWindow}
              disabled={!screen}
              aria-label={t('designer.canvas.fitToWindow')}
            >
              <Maximize2 size={16} />
            </Button>
          </span>
        </SimpleTooltip>
      </div>
    </footer>
  )
}
