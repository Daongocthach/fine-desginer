import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Label } from '@/common/components/ui/label'
import { Switch } from '@/common/components/ui/switch'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

interface CanvasStatusBarProps {
  showGrid: boolean
  onGridChange: (shown: boolean) => void
  showRulers: boolean
  onRulersChange: (shown: boolean) => void
  /** Runtime preview: shows how many tags are forced by the simulator. */
  forcedCount?: number
  onReleaseForced?: () => void
}

/** Footer under the canvas: grid/ruler switches and forced simulator tags. Screen size and zoom live in the header. */
export function CanvasStatusBar({
  showGrid,
  onGridChange,
  showRulers,
  onRulersChange,
  forcedCount = 0,
  onReleaseForced,
}: CanvasStatusBarProps) {
  const { t } = useTranslation()
  // Phones: the tab bar under the canvas pads the bottom safe area instead.
  return (
    <footer className="flex h-[calc(3.5rem+env(safe-area-inset-bottom,0px))] shrink-0 items-center gap-3 border-t border-border bg-field-hover px-5 pb-[env(safe-area-inset-bottom,0px)] text-xs text-muted-foreground max-md:h-9 max-md:px-2 max-md:pb-0 max-md:text-2xs">
      <div className="flex min-w-0 items-center gap-5">
        <Label className="flex shrink-0 items-center gap-2 text-[length:inherit] font-normal text-foreground/80">
          {t('designer.properties.showGrid')}
          <Switch size="sm" checked={showGrid} onCheckedChange={onGridChange} />
        </Label>
        <SimpleTooltip content={t('designer.tools.rulersToggle')}>
          <Label className="flex shrink-0 items-center gap-2 text-[length:inherit] font-normal text-foreground/80 max-md:hidden">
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
    </footer>
  )
}
