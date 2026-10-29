import { HMI_COLORS } from '@/features/widgets/constants/hmi-colors.constants'
import { useTranslation } from 'react-i18next'
import { DEFAULT_VALUE_DECIMALS } from '@/features/widgets/utils/widget-values.utils'
import { configBoolean, configNumber, configString, hasShadowEffect } from '../../../utils/inspector.utils'
import { DesignGroup } from '../DesignGroup'
import { InlineTagBinding } from '../InlineTagBinding'
import { ColorControl, NumberControl, SegmentedControl, TextControl, ToggleControl } from '../InspectorControls'
import { StandardStyleGroup } from '../StandardGroups'
import { Section } from './DesignFields'
import type { TypeDesignProps } from './widget-design.types'

export function ProgressDesign({ widget, onConfigChange, onChange, projectId, layout, effects }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  return (
    <>
      <DesignGroup kind="content">
        <Section id="data" title={t('designer.inspector.groups.designData')}>
          <InlineTagBinding
            widget={widget}
            property="value"
            label={t('designer.properties.value')}
            projectId={projectId}
            fallback={String(configNumber(config, 'value', 0))}
            onBindingsChange={(bindings) => onChange({ bindings })}
          />
          <NumberControl
            label={t('designer.inspector.fields.staticValue')}
            value={configNumber(config, 'value', 0)}
            onChange={(value) => onConfigChange({ value })}
          />
        </Section>
        <Section id="range" title={t('designer.inspector.groups.range')}>
          <NumberControl
            label={t('designer.inspector.fields.min')}
            value={configNumber(config, 'min', 0)}
            onChange={(min) => onConfigChange({ min })}
          />
          <NumberControl
            label={t('designer.inspector.fields.max')}
            value={configNumber(config, 'max', 100)}
            onChange={(max) => onConfigChange({ max })}
          />
        </Section>
        <Section id="display" title={t('designer.inspector.groups.display')}>
          <ToggleControl
            label={t('designer.inspector.fields.showValue')}
            value={configBoolean(config, 'showValue', true)}
            onChange={(showValue) => onConfigChange({ showValue })}
          />
          <NumberControl
            label={t('designer.inspector.fields.decimals')}
            value={configNumber(config, 'decimals', DEFAULT_VALUE_DECIMALS)}
            min={0}
            max={6}
            onChange={(decimals) => onConfigChange({ decimals })}
          />
          <TextControl
            enableSymbols
            label={t('designer.properties.unit')}
            value={configString(config, 'unit', '%')}
            onChange={(unit) => onConfigChange({ unit })}
          />
          <SegmentedControl
            label={t('designer.inspector.fields.direction')}
            value={configString(config, 'orientation', 'horizontal')}
            options={[
              { value: 'horizontal', label: t('designer.inspector.direction.horizontal') },
              { value: 'vertical', label: t('designer.inspector.direction.vertical') },
            ]}
            onChange={(orientation) => onConfigChange({ orientation })}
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
            <ColorControl
              label={t('designer.inspector.fields.progressColor')}
              value={configString(config, 'color', HMI_COLORS.accent)}
              onChange={(color) => onConfigChange({ color })}
            />
            <ColorControl
              label={t('designer.properties.trackColor')}
              value={configString(config, 'trackColor', '#e2e8f0')}
              onChange={(trackColor) => onConfigChange({ trackColor })}
            />
            <NumberControl
              label={t('designer.properties.cornerRadius')}
              value={configNumber(config, 'barRadius', 999)}
              min={0}
              max={999}
              onChange={(barRadius) => onConfigChange({ barRadius })}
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
