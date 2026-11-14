import { useTranslation } from 'react-i18next'
import { configList } from './layer-list.utils'
import { configString } from '../../../utils/inspector.utils'
import { InspectorSection } from '../../InspectorSection'
import { SegmentedControl } from '../InspectorControls'
import { SHADOW_SIZES } from './figma-design.constants'
import type { EffectsSectionProps } from './figma-design.types'
import { EffectLayersEditor } from './EffectLayersEditor'
import { TextEffectsFields } from './TextEffectsFields'

export function EffectsSection(props: EffectsSectionProps) {
  const { t } = useTranslation()
  const { config } = props.widget
  const shadowSize = configString(config, 'shadowSize', 'none')
  const hasEffects =
    shadowSize !== 'none' ||
    configList(config, 'effects').length > 0 ||
    config.textShadow !== undefined ||
    (config.textTransform !== undefined && config.textTransform !== 'none')
  return (
    <InspectorSection id="design.effects" title={t('designer.inspector.groups.effects')} defaultOpen={hasEffects}>
      <ShadowField {...props} />
      <EffectLayersEditor {...props} />
      <TextEffectsFields {...props} />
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
