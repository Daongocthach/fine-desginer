import { useTranslation } from 'react-i18next'
import { configString } from '../../../utils/inspector.utils'
import { InspectorSection } from '../../InspectorSection'
import { SegmentedControl } from '../InspectorControls'
import { SHADOW_SIZES } from './figma-design.constants'
import type { EffectsSectionProps } from './figma-design.types'

export function EffectsSection(props: EffectsSectionProps) {
  const { t } = useTranslation()
  const value = configString(props.widget.config, 'shadowSize', 'none')
  return (
    <InspectorSection id="design.effects" title={t('designer.inspector.groups.effects')} defaultOpen={value !== 'none'}>
      <ShadowField {...props} />
    </InspectorSection>
  )
}

/** Drop shadow size, without the section around it. */
export function ShadowField({ widget, onConfigChange }: EffectsSectionProps) {
  const { t } = useTranslation()
  const value = configString(widget.config, 'shadowSize', 'none')
  return (
    <SegmentedControl
      label={t('designer.properties.dropShadow')}
      value={(SHADOW_SIZES as readonly string[]).includes(value) ? value : 'none'}
      options={SHADOW_SIZES.map((size) => ({ value: size, label: t(`designer.inspector.shadows.${size}`) }))}
      onChange={(shadowSize) => onConfigChange({ shadowSize })}
    />
  )
}
