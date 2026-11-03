import { AdvancedGeometryFields, Section, StateRow, WriteConfirmFields } from './DesignFields'
import { GeometrySection } from './GeometrySection'
import { AdvancedStyleSection } from './AdvancedStyleSection'
import { HMI_COLORS } from '@/features/widgets/constants/hmi-colors.constants'
import { useTranslation } from 'react-i18next'
import { configString } from '../../../utils/inspector.utils'
import { useBindingsChange } from '../../../hooks/useBindingsChange'
import { InlineTagBinding } from '../InlineTagBinding'
import { ColorControl, SegmentedControl, TextControl, ToggleControl } from '../InspectorControls'
import type { TypeDesignProps } from './widget-design.types'

export function SwitchDesign({ widget, onConfigChange, onChange, projectId, widgets }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const bindingsChange = useBindingsChange(onChange)
  return (
    <>
      <Section flat hideTitle id="content" title={t('designer.inspector.groups.content')}>
        <TextControl
          enableSymbols
          label={t('designer.properties.label')}
          value={configString(config, 'label')}
          placeholder={t('designer.properties.noLabel')}
          onChange={(label) => onConfigChange({ label })}
        />
      </Section>
      <Section flat id="data" title={t('designer.inspector.groups.designData')}>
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
      </Section>
      <Section flat id="state" title={t('designer.inspector.groups.state')}>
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

      <GeometrySection ratioLock widget={widget} widgets={widgets} onChange={onChange} />
      <AdvancedStyleSection
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        fill={false}
        stroke={false}
        radius={false}
      >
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
        <WriteConfirmFields config={config} onConfigChange={onConfigChange} />
        <AdvancedGeometryFields widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      </AdvancedStyleSection>
    </>
  )
}
