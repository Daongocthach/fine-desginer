import { Link2, Unlink2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Label } from '@/common/components/ui/label'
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
      <Label className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.fields.resizing')}</Label>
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
        <SimpleTooltip
          content={ratioLocked ? t('designer.properties.unlockRatio') : t('designer.properties.lockRatio')}
        >
          <Toggle
            size="xs"
            pressed={ratioLocked}
            onPressedChange={() => toggleRatioLocked()}
            aria-label={t('designer.properties.lockRatio')}
            className="h-8.5 w-8.5 min-w-0 shrink-0 border border-input/70 bg-field/50 p-0 text-muted-foreground hover:bg-accent/60 hover:text-foreground data-[state=on]:border-primary/40 data-[state=on]:bg-primary/10 data-[state=on]:text-primary data-[state=on]:hover:bg-primary/15 data-[state=on]:hover:text-primary"
          >
            {ratioLocked ? <Link2 size={13} aria-hidden="true" /> : <Unlink2 size={13} aria-hidden="true" />}
          </Toggle>
        </SimpleTooltip>
      </div>
    </div>
  )
}
