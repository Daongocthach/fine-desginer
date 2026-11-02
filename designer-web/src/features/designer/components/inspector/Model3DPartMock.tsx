import { useTranslation } from 'react-i18next'
import type {
  Model3DMockSwing,
  Model3DPart,
  Model3DPartMock,
  Model3DSettings,
  WidgetConfig,
} from '@/features/widgets/types'
import { MAX_MOCK_PERIOD, MAX_MOCK_SPIN, MIN_MOCK_PERIOD } from '@/features/widgets/utils/model-3d-mock.utils'
import { withPartStyle } from '@/features/widgets/utils/model-3d.utils'
import { InspectorHint, NumberControl, ToggleControl } from './InspectorControls'

/** Swing a part starts with when it is switched on. */
const DEFAULT_SWING: Record<'angle' | 'move', Model3DMockSwing> = {
  angle: { min: 0, max: 90, period: 4 },
  move: { min: 0, max: 20, period: 4 },
}

interface Model3DPartMockProps {
  part: Model3DPart
  settings: Model3DSettings
  onConfigChange: (patch: WidgetConfig) => void
}

/**
 * Tag-free sample motion of one part (demos, mock-ups): spin, a swing of the
 * angle or travel and blinking, run by the viewer. A bound tag wins over it.
 */
export function Model3DPartMock({ part, settings, onConfigChange }: Model3DPartMockProps) {
  const { t } = useTranslation()
  const mock = settings.parts[part.key]?.mock ?? {}
  const setMock = (patch: Partial<Model3DPartMock>) =>
    onConfigChange({ parts: withPartStyle(settings.parts, part.key, { mock: { ...mock, ...patch } }) })

  const swing = (property: 'angle' | 'move', unit: string) => {
    const value = mock[property]
    const setSwing = (patch: Partial<Model3DMockSwing>) =>
      setMock({ [property]: { ...(value ?? DEFAULT_SWING[property]), ...patch } })
    return (
      <>
        <ToggleControl
          label={t(`designer.model3d.mock.${property}`)}
          value={Boolean(value)}
          onChange={(on) => setMock({ [property]: on ? DEFAULT_SWING[property] : undefined })}
        />
        {value && (
          <div className="space-y-2 pl-3">
            <NumberControl
              label={t('designer.model3d.mock.from')}
              value={value.min}
              unit={unit}
              onChange={(min) => setSwing({ min })}
            />
            <NumberControl
              label={t('designer.model3d.mock.to')}
              value={value.max}
              unit={unit}
              onChange={(max) => setSwing({ max })}
            />
            <NumberControl
              label={t('designer.model3d.mock.period')}
              value={value.period}
              min={MIN_MOCK_PERIOD}
              max={MAX_MOCK_PERIOD}
              step={0.5}
              unit="s"
              onChange={(period) => setSwing({ period })}
            />
          </div>
        )}
      </>
    )
  }

  return (
    <div className="space-y-2 border-t border-border p-3">
      <p className="text-xs font-semibold text-foreground">{t('designer.model3d.mock.title')}</p>
      <NumberControl
        label={t('designer.model3d.mock.spin')}
        value={mock.spin ?? 0}
        min={-MAX_MOCK_SPIN}
        max={MAX_MOCK_SPIN}
        step={10}
        unit="°/s"
        onChange={(spin) => setMock({ spin })}
      />
      {swing('angle', '°')}
      {swing('move', '%')}
      <ToggleControl
        label={t('designer.model3d.mock.blink')}
        value={Boolean(mock.blink)}
        onChange={(blink) => setMock({ blink: blink || undefined })}
      />
      <InspectorHint>{t('designer.model3d.mock.hint')}</InspectorHint>
    </div>
  )
}
