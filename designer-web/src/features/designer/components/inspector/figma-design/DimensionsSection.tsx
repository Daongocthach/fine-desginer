import { Link2, Unlink2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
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
    </InspectorSection>
  )
}
