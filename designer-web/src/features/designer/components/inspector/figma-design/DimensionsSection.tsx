import { Link2, Unlink2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { FigmaNumberField } from '../../FigmaField'
import { useRatioLockedSize } from '../../../hooks/useRatioLockedSize'
import { InspectorSection } from '../../InspectorSection'
import type { DimensionsSectionProps } from './figma-design.types'

export function DimensionsSection({ widget, onChange }: DimensionsSectionProps) {
  const { t } = useTranslation()
  const { ratioLocked, toggleRatioLocked, setWidth, setHeight } = useRatioLockedSize(widget, onChange)

  return (
    <InspectorSection id="design.dimensions" title={t('designer.properties.dimensions')}>
      {/* Kích thước W, H & lock */}
      <div>
        <div className="flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-2 gap-2">
            <FigmaNumberField
              prefix="W"
              ariaLabel={t('designer.properties.width')}
              value={widget.width}
              min={1}
              unit="px"
              onChange={setWidth}
            />
            <FigmaNumberField
              prefix="H"
              ariaLabel={t('designer.properties.height')}
              value={widget.height}
              min={1}
              unit="px"
              onChange={setHeight}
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
    </InspectorSection>
  )
}
