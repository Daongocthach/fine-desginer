import { SquareRoundCorner } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { CornerRadii } from '@/features/widgets/types/frame-style.types'
import { FigmaNumberField } from '../../FigmaField'
import { configNumber } from '../../../utils/inspector.utils'
import { InspectorSection } from '../../InspectorSection'
import { INSPECTOR_LABEL_CLASS, INSPECTOR_PAIR_CLASS } from '../inspector-styles'
import type { AppearanceSectionProps } from './figma-design.types'

/** Opacity of the whole widget and its corner radius. */
export function AppearanceSection(props: AppearanceSectionProps) {
  const { t } = useTranslation()
  if (props.opacity === false && props.radius === false) return null
  return (
    <InspectorSection id="design.appearance" title={t('designer.properties.appearance')}>
      <AppearanceFields {...props} />
    </InspectorSection>
  )
}

/** Opacity and corner radius fields, without the section around them. */
export function AppearanceFields({ widget, onConfigChange, radius, opacity }: AppearanceSectionProps) {
  const { t } = useTranslation()
  const config = widget.config
  const showOpacity = opacity !== false
  const showRadius = radius !== false
  if (!showOpacity && !showRadius) return null
  const opacityPct = Math.round(configNumber(config, 'opacity', 1) * 100)
  const radiusValue = configNumber(config, 'radius', radius ? radius.fallback : 0)
  const independent = Array.isArray(config.radiusCorners)
  const corners = cornersOf(config.radiusCorners, radiusValue)
  const cornersLabel = t('designer.inspector.frameStyle.independentCorners')

  const setIndependent = (on: boolean) =>
    onConfigChange(
      on
        ? { radiusCorners: [radiusValue, radiusValue, radiusValue, radiusValue] }
        : { radiusCorners: undefined, radius: corners[0] },
    )
  const setCorner = (index: number, value: number) => {
    const next = [...corners] as CornerRadii
    next[index] = Math.max(0, value)
    onConfigChange({ radiusCorners: next })
  }

  const cornerToggle = (pressed: boolean) => (
    <SimpleTooltip content={cornersLabel}>
      <Toggle
        size="xs"
        aria-label={cornersLabel}
        pressed={pressed}
        onPressedChange={setIndependent}
        className="mb-1 text-muted-foreground data-[state=on]:text-primary"
      >
        <SquareRoundCorner size={13} aria-hidden="true" />
      </Toggle>
    </SimpleTooltip>
  )

  return (
    <>
      <div className={showOpacity && showRadius && !independent ? INSPECTOR_PAIR_CLASS : undefined}>
        {showOpacity && (
          <div>
            <span className={INSPECTOR_LABEL_CLASS}>{t('designer.properties.opacity')}</span>
            <FigmaNumberField
              ariaLabel={t('designer.properties.opacity')}
              value={opacityPct}
              min={0}
              max={100}
              unit="%"
              onChange={(val) => onConfigChange({ opacity: val / 100 })}
            />
          </div>
        )}
        {showRadius && !independent && (
          <div>
            <div className="flex items-center justify-between gap-1">
              <span className={INSPECTOR_LABEL_CLASS}>{t('designer.properties.cornerRadius')}</span>
              {cornerToggle(false)}
            </div>
            <FigmaNumberField
              ariaLabel={t('designer.properties.cornerRadius')}
              value={radiusValue}
              min={0}
              unit="px"
              onChange={(r) => onConfigChange({ radius: Math.max(0, r) })}
            />
          </div>
        )}
      </div>
      {showRadius && independent && (
        <div>
          <div className="flex items-center justify-between gap-1">
            <span className={INSPECTOR_LABEL_CLASS}>{t('designer.properties.cornerRadius')}</span>
            {cornerToggle(true)}
          </div>
          <div className={INSPECTOR_PAIR_CLASS}>
            {CORNER_KEYS.map(({ key, short }, index) => (
              <FigmaNumberField
                key={key}
                prefix={short}
                ariaLabel={t(`designer.inspector.frameStyle.${key}`)}
                value={corners[index]}
                min={0}
                unit="px"
                onChange={(value) => setCorner(index, value)}
              />
            ))}
          </div>
        </div>
      )}
    </>
  )
}

const CORNER_KEYS = [
  { key: 'cornerTL', short: 'TL' },
  { key: 'cornerTR', short: 'TR' },
  { key: 'cornerBR', short: 'BR' },
  { key: 'cornerBL', short: 'BL' },
] as const

/** The four corner radii: `radiusCorners` when valid, otherwise the single radius on every corner. */
function cornersOf(value: unknown, fallback: number): CornerRadii {
  if (Array.isArray(value) && value.length === 4 && value.every((c) => typeof c === 'number')) {
    return [...value] as CornerRadii
  }
  return [fallback, fallback, fallback, fallback]
}
