import { useTranslation } from 'react-i18next'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { Model3DPart, Model3DPartStyle, Model3DSettings, WidgetConfig } from '@/features/widgets/types'
import {
  DEFAULT_BLINK_COLOR,
  DEFAULT_BLINK_PERIOD_MS,
  MAX_BLINK_PERIOD_MS,
  MIN_BLINK_PERIOD_MS,
  withPartStyle,
} from '@/features/widgets/utils/model-3d.utils'
import { ColorControl, InspectorHint, NumberControl } from './InspectorControls'

interface Model3DPartLookProps {
  part: Model3DPart
  settings: Model3DSettings
  onConfigChange: (patch: WidgetConfig) => void
}

/**
 * How one part of a MODEL_3D widget is drawn: its colour, opacity (to see
 * inside a housing) and the glow a bound `blink` tag switches on.
 */
export function Model3DPartLook({ part, settings, onConfigChange }: Model3DPartLookProps) {
  const { t } = useTranslation()
  const style = settings.parts[part.key]
  const setStyle = (patch: Model3DPartStyle) =>
    onConfigChange({ parts: withPartStyle(settings.parts, part.key, patch) })
  return (
    <div className="space-y-2 border-t border-border p-3">
      <SimpleTooltip content={part.name}>
        <p className="truncate text-xs font-semibold text-foreground">
          {t('designer.model3d.look.title', { name: part.name })}
        </p>
      </SimpleTooltip>
      <ColorControl
        label={t('designer.model3d.look.color')}
        value={style?.color}
        fallback="#b8bfcc"
        onChange={(color) => setStyle({ color })}
        onClear={style?.color ? () => setStyle({ color: undefined }) : undefined}
      />
      <NumberControl
        label={t('designer.model3d.look.opacity')}
        value={style?.opacity ?? 100}
        min={0}
        max={100}
        step={5}
        unit="%"
        onChange={(opacity) => setStyle({ opacity })}
      />
      <ColorControl
        label={t('designer.model3d.look.blinkColor')}
        value={style?.blinkColor}
        fallback={DEFAULT_BLINK_COLOR}
        onChange={(blinkColor) => setStyle({ blinkColor })}
        onClear={style?.blinkColor ? () => setStyle({ blinkColor: undefined }) : undefined}
      />
      <NumberControl
        label={t('designer.model3d.look.blinkPeriod')}
        value={style?.blinkPeriodMs ?? DEFAULT_BLINK_PERIOD_MS}
        min={MIN_BLINK_PERIOD_MS}
        max={MAX_BLINK_PERIOD_MS}
        step={100}
        unit="ms"
        onChange={(blinkPeriodMs) => setStyle({ blinkPeriodMs })}
      />
      <InspectorHint>{t('designer.model3d.look.hint')}</InspectorHint>
    </div>
  )
}
