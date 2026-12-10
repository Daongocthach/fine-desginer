import { useTranslation } from 'react-i18next'
import { Check, Maximize2, Minus, Plus } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { MAX_ZOOM, MIN_ZOOM, ZOOM_STEP } from '../constants'
import { useDesignerActions, useDesignerStore } from '../stores/designer.store'
import { formatShortcut } from '../utils/shortcut.utils'

const ZOOM_PRESETS = [0.25, 0.5, 0.75, 1, 1.5, 2] as const

const STEP_BUTTON_CLASS =
  'size-8 rounded-md text-foreground/80 hover:bg-accent hover:text-foreground max-md:size-6 [&_svg]:size-4 max-md:[&_svg]:size-3.5'

interface CanvasZoomControlProps {
  onFitToWindow?: () => void
}

/** Status bar zoom stepper "− 35% +": the percentage opens zoom presets and fit to window. */
export function CanvasZoomControl({ onFitToWindow }: CanvasZoomControlProps) {
  const { t } = useTranslation()
  const zoom = useDesignerStore((s) => s.zoom)
  const hasScreen = useDesignerStore((s) => Boolean(s.screen))
  const { setZoom } = useDesignerActions()
  const percent = Math.round(zoom * 100)
  const clamp = (value: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100))

  return (
    <div className="flex shrink-0 items-center gap-1 rounded-lg border border-border bg-background p-1 shadow-xs max-md:p-0.5">
      <SimpleTooltip content={`${t('designer.zoomOut')} (${formatShortcut(['mod', '−'])})`}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={!hasScreen || zoom <= MIN_ZOOM}
          onClick={() => setZoom(clamp(zoom - ZOOM_STEP))}
          aria-label={t('designer.zoomOut')}
          className={STEP_BUTTON_CLASS}
        >
          <Minus aria-hidden="true" />
        </Button>
      </SimpleTooltip>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            disabled={!hasScreen}
            aria-label={t('designerHeader.zoom')}
            className="h-8 min-w-16 rounded-md px-2 text-sm font-medium text-foreground tabular-nums hover:bg-accent data-[state=open]:bg-accent max-md:h-6 max-md:min-w-12 max-md:text-xs"
          >
            {percent}%
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" side="top" className="w-48 p-1.5">
          {onFitToWindow && (
            <>
              <DropdownMenuItem onSelect={onFitToWindow} className="gap-2 text-xs">
                <Maximize2 size={14} />
                {t('designer.canvas.fitToWindow')}
                <DropdownMenuShortcut>{formatShortcut(['shift', '1'])}</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          {ZOOM_PRESETS.map((preset) => {
            const selected = Math.abs(zoom - preset) < 0.001
            return (
              <DropdownMenuItem
                key={preset}
                onSelect={() => setZoom(preset)}
                className={cn('justify-between font-mono text-xs tabular-nums', selected && 'text-primary')}
              >
                {Math.round(preset * 100)}%{selected && <Check size={13} className="text-primary" />}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      <SimpleTooltip content={`${t('designer.zoomIn')} (${formatShortcut(['mod', '+'])})`}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={!hasScreen || zoom >= MAX_ZOOM}
          onClick={() => setZoom(clamp(zoom + ZOOM_STEP))}
          aria-label={t('designer.zoomIn')}
          className={STEP_BUTTON_CLASS}
        >
          <Plus aria-hidden="true" />
        </Button>
      </SimpleTooltip>
    </div>
  )
}
