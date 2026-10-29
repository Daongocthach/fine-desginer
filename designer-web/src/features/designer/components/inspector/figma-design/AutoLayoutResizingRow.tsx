import { Link2, Unlink2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import type { LayoutSizeMode } from '../../../types/auto-layout.types'
import { INSPECTOR_LABEL_CLASS } from '../inspector-styles'
import { AutoLayoutSizeField } from './AutoLayoutSizeField'

interface AutoLayoutResizingRowProps {
  width: number
  height: number
  setWidth: (width: number) => void
  setHeight: (height: number) => void
  widthMode: LayoutSizeMode
  heightMode: LayoutSizeMode
  setSizeMode: (axis: 'width' | 'height', mode: LayoutSizeMode) => void
  ratioLocked: boolean
  toggleRatioLocked: () => void
}

/** W / H of the container with their fill / fixed modes and the ratio lock. */
export function AutoLayoutResizingRow({
  width,
  height,
  setWidth,
  setHeight,
  widthMode,
  heightMode,
  setSizeMode,
  ratioLocked,
  toggleRatioLocked,
}: AutoLayoutResizingRowProps) {
  const { t } = useTranslation()
  return (
    <div>
      <label className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.resizing')}</label>
      <div className="flex items-center gap-1.5">
        <div className="grid flex-1 grid-cols-2 gap-2">
          <AutoLayoutSizeField
            prefix="W"
            value={width}
            onValueChange={setWidth}
            sizeMode={widthMode}
            onSizeModeChange={(mode) => setSizeMode('width', mode)}
          />
          <AutoLayoutSizeField
            prefix="H"
            value={height}
            onValueChange={setHeight}
            sizeMode={heightMode}
            onSizeModeChange={(mode) => setSizeMode('height', mode)}
          />
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={toggleRatioLocked}
          aria-pressed={ratioLocked}
          aria-label={t('designer.properties.lockRatio')}
          title={ratioLocked ? t('designer.properties.unlockRatio') : t('designer.properties.lockRatio')}
          className={cn(
            'h-8.5 w-8.5 shrink-0 border border-input/70 bg-field/50 active:scale-100',
            ratioLocked
              ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary'
              : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
          )}
        >
          {ratioLocked ? <Link2 size={13} aria-hidden="true" /> : <Unlink2 size={13} aria-hidden="true" />}
        </Button>
      </div>
    </div>
  )
}
