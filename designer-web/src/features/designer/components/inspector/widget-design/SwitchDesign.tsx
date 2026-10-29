import { HMI_COLORS } from '@/features/widgets/constants/hmi-colors.constants'
import { useTranslation } from 'react-i18next'
import { configString, hasShadowEffect } from '../../../utils/inspector.utils'
import { useBindingsChange } from '../../../hooks/useBindingsChange'
import { DesignGroup } from '../DesignGroup'
import { InlineTagBinding } from '../InlineTagBinding'
import { ColorControl, SegmentedControl, TextControl, ToggleControl } from '../InspectorControls'
import { StandardStyleGroup } from '../StandardGroups'
import { Section, StateRow, WriteConfirmFields } from './DesignFields'
import type { TypeDesignProps } from './widget-design.types'

export function SwitchDesign({ widget, onConfigChange, onChange, projectId, layout, effects }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const bindingsChange = useBindingsChange(onChange)
  return (
    <>
      <DesignGroup kind="content">
        <Section id="content" title={t('designer.inspector.groups.content')}>
          <TextControl
            enableSymbols
            label={t('designer.properties.label')}
            value={configString(config, 'label')}
            placeholder={t('designer.properties.noLabel', 'Không có nhãn')}
            onChange={(label) => onConfigChange({ label })}
          />
        </Section>
        <Section id="data" title={t('designer.inspector.groups.designData')}>
          <InlineTagBinding
            widget={widget}
            property="value"
            label={t('designer.properties.value')}
            projectId={projectId}
            showMode
            onBindingsChange={bindingsChange}
          />
          <ToggleControl
            label={t('designer.inspector.fields.defaultOn')}
            value={config.value === true || config.state === 'on'}
            onChange={(value) => onConfigChange({ value, state: value ? 'on' : 'off' })}
          />
          <WriteConfirmFields config={config} onConfigChange={onConfigChange} />
        </Section>
        <Section id="state" title={t('designer.inspector.groups.state')}>
          <StateRow
            title={t('widgets.states.on')}
            color={configString(config, 'activeColor', HMI_COLORS.ok)}
            label={configString(config, 'textOn')}
            onColor={(activeColor) => onConfigChange({ activeColor })}
            onLabel={(textOn) => onConfigChange({ textOn })}
          />
          <StateRow
            title={t('widgets.states.off')}
            color={configString(config, 'inactiveColor', '#cbd5e1')}
            label={configString(config, 'textOff')}
            onColor={(inactiveColor) => onConfigChange({ inactiveColor })}
            onLabel={(textOff) => onConfigChange({ textOff })}
          />
        </Section>
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        fill={false}
        stroke={false}
        radius={false}
        typeStyle={
          <>
            <SegmentedControl
              label={t('designer.properties.size')}
              value={configString(config, 'size', 'md')}
              options={[
                { value: 'sm', label: 'S' },
                { value: 'md', label: 'M' },
                { value: 'lg', label: 'L' },
              ]}
              onChange={(size) => onConfigChange({ size })}
            />
            <ColorControl
              label={t('designer.inspector.fields.thumbColor')}
              value={configString(config, 'thumbColor', '#ffffff')}
              onChange={(thumbColor) => onConfigChange({ thumbColor })}
            />
            <ColorControl
              label={t('designer.properties.labelColor')}
              value={configString(config, 'textColor', '#334155')}
              onChange={(textColor) => onConfigChange({ textColor })}
            />
          </>
        }
      />
      <DesignGroup kind="effects" configured={hasShadowEffect(config)}>
        {effects}
      </DesignGroup>
    </>
  )
}
