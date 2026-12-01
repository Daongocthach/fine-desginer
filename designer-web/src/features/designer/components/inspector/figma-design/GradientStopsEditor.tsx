import { Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import type { GradientStop } from '@/features/widgets/types/frame-style.types'
import { FigmaColorPill } from '../../FigmaColorPill'
import { FigmaNumberField } from '../../FigmaField'
import { INSPECTOR_LABEL_CLASS } from '../inspector-styles'
import { removeAt, replaceAt } from './layer-list.utils'

/** A gradient needs at least two stops. */
export const MIN_GRADIENT_STOPS = 2
const NEW_STOP: GradientStop = { color: '#94a3b8', position: 50 }

function clampPercent(value: number) {
  return Math.min(100, Math.max(0, value))
}

/** Editable list of gradient colour stops (colour + position %). */
export function GradientStopsEditor({
  stops,
  onChange,
}: {
  stops: GradientStop[]
  onChange: (stops: GradientStop[]) => void
}) {
  const { t } = useTranslation()
  const canRemove = stops.length > MIN_GRADIENT_STOPS
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.frameStyle.stops')}</span>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="gap-1 text-xs"
          onClick={() => onChange([...stops, { ...NEW_STOP }])}
        >
          <Plus size={12} />
          {t('designer.inspector.frameStyle.addStop')}
        </Button>
      </div>
      {stops.map((stop, index) => (
        <div key={index} className="flex min-w-0 items-center gap-1.5">
          <FigmaColorPill
            ariaLabel={t('designer.inspector.frameStyle.color')}
            color={stop.color}
            allowGradient={false}
            className="min-w-0 flex-1"
            onChangeColor={(color) => onChange(replaceAt(stops, index, { ...stop, color }))}
          />
          <FigmaNumberField
            ariaLabel={t('designer.inspector.frameStyle.position')}
            value={stop.position}
            unit="%"
            min={0}
            max={100}
            step={1}
            className="w-24 shrink-0"
            onChange={(position) => onChange(replaceAt(stops, index, { ...stop, position: clampPercent(position) }))}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={!canRemove}
            aria-label={t('designer.inspector.frameStyle.remove')}
            className="shrink-0 text-muted-foreground hover:text-foreground"
            onClick={() => onChange(removeAt(stops, index))}
          >
            <Trash2 size={12} />
          </Button>
        </div>
      ))}
    </div>
  )
}
