import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, Maximize2, Minus, Monitor, Plus } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { cn } from '@/utils/cn'
import { MAX_ZOOM, MIN_ZOOM, ZOOM_STEP } from '../../constants'
import { useDesignerActions, useDesignerStore } from '../../stores/designer.store'
import { formatShortcut } from '../../utils/shortcut.utils'

const ZOOM_PRESETS = [0.25, 0.5, 0.75, 1, 1.5, 2] as const

interface HeaderZoomControlProps {
  onFitToWindow: () => void
}

/** Header pill "1920 × 1080 · 50%": opens zoom presets, zoom in/out and fit to window. */
export function HeaderZoomControl({ onFitToWindow }: HeaderZoomControlProps) {
  const { t } = useTranslation()
  // Primitives only: a fresh `{ width, height }` object would defeat useShallow and loop renders.
  const { screenWidth, screenHeight, zoom } = useDesignerStore(
    useShallow((s) => ({ screenWidth: s.screen?.width, screenHeight: s.screen?.height, zoom: s.zoom })),
  )
  const screen = screenWidth != null && screenHeight != null ? { width: screenWidth, height: screenHeight } : null
  const { setZoom } = useDesignerActions()
  const percent = Math.round(zoom * 100)
  const clamp = (value: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100))

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={!screen}
          aria-label={t('designerHeader.zoom')}
          className="h-9 gap-2 rounded-lg border-border bg-card px-3 text-sm font-medium text-foreground shadow-none hover:bg-accent data-[state=open]:bg-accent"
        >
          <Monitor size={16} className="text-foreground/80" aria-hidden="true" />
          {screen && (
            <span className="tabular-nums @max-5xl/header:hidden">
              {screen.width} × {screen.height}
            </span>
          )}
          <span className="text-muted-foreground @max-5xl/header:hidden" aria-hidden="true">
            ·
          </span>
          <span className="tabular-nums">{percent}%</span>
          <ChevronDown size={14} className="text-muted-foreground" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="w-52 p-1.5">
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            setZoom(clamp(zoom + ZOOM_STEP))
          }}
          disabled={zoom >= MAX_ZOOM}
          className="gap-2 text-xs"
        >
          <Plus size={14} />
          {t('designer.zoomIn')}
          <DropdownMenuShortcut>{formatShortcut(['mod', '+'])}</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            setZoom(clamp(zoom - ZOOM_STEP))
          }}
          disabled={zoom <= MIN_ZOOM}
          className="gap-2 text-xs"
        >
          <Minus size={14} />
          {t('designer.zoomOut')}
          <DropdownMenuShortcut>{formatShortcut(['mod', '−'])}</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onFitToWindow} className="gap-2 text-xs">
          <Maximize2 size={14} />
          {t('designer.canvas.fitToWindow')}
          <DropdownMenuShortcut>{formatShortcut(['shift', '1'])}</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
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
  )
}
