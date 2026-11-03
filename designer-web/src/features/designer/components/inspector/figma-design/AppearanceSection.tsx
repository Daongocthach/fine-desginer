import { useTranslation } from 'react-i18next'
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

  return (
    <div className={showOpacity && showRadius ? INSPECTOR_PAIR_CLASS : undefined}>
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
      {showRadius && (
        <div>
          <span className={INSPECTOR_LABEL_CLASS}>{t('designer.properties.cornerRadius')}</span>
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
  )
}
