import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/common/components/ui/button'
import { Label } from '@/common/components/ui/label'
import { Switch } from '@/common/components/ui/switch'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useDesignerStore } from '../stores/designer.store'
import { CanvasZoomControl } from './CanvasZoomControl'

interface CanvasStatusBarProps {
  showGrid: boolean
  onGridChange: (shown: boolean) => void
  showRulers: boolean
  onRulersChange: (shown: boolean) => void
  onFitToWindow?: () => void
  /** Runtime preview: shows how many tags are forced by the simulator. */
  forcedCount?: number
  onReleaseForced?: () => void
}

/** Footer under the canvas: screen size and grid/ruler switches on the left, forced simulator tags, and the zoom stepper on the right. */
export function CanvasStatusBar({
  showGrid,
  onGridChange,
  showRulers,
  onRulersChange,
  onFitToWindow,
  forcedCount = 0,
  onReleaseForced,
}: CanvasStatusBarProps) {
  const { t } = useTranslation()
  // Primitives only: a fresh `{ width, height }` object would defeat useShallow and loop renders.
  const { screenWidth, screenHeight } = useDesignerStore(
    useShallow((s) => ({ screenWidth: s.screen?.width, screenHeight: s.screen?.height })),
  )
  // Phones: the tab bar under the canvas pads the bottom safe area instead.
  return (
    <footer className="flex h-[calc(3.5rem+env(safe-area-inset-bottom,0px))] shrink-0 items-center justify-between gap-3 border-t border-border bg-field-hover px-5 pb-[env(safe-area-inset-bottom,0px)] text-xs text-muted-foreground max-md:h-9 max-md:px-2 max-md:pb-0 max-md:text-2xs">
      <div className="flex min-w-0 items-center gap-6 max-md:gap-3">
        {screenWidth != null && screenHeight != null && (
          <span className="shrink-0 text-sm text-muted-foreground tabular-nums max-md:text-xs">
            {screenWidth} × {screenHeight}
          </span>
        )}
        <Label className="flex shrink-0 items-center gap-2.5 text-sm font-normal text-foreground max-md:text-xs">
          {t('designer.properties.showGrid')}
          <Switch checked={showGrid} onCheckedChange={onGridChange} />
        </Label>
        <SimpleTooltip content={t('designer.tools.rulersToggle')}>
          <Label className="flex shrink-0 items-center gap-2.5 text-sm font-normal text-foreground max-md:hidden">
            {t('designer.tools.rulers')}
            <Switch checked={showRulers} onCheckedChange={onRulersChange} />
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
      <CanvasZoomControl onFitToWindow={onFitToWindow} />
    </footer>
  )
}
