import { HMI_COLORS } from '@/features/widgets/constants/hmi-colors.constants'
import { useTranslation } from 'react-i18next'
import { configNumber, configString, hasShadowEffect, readOptions } from '../../../utils/inspector.utils'
import { DesignGroup } from '../DesignGroup'
import { InlineTagBinding } from '../InlineTagBinding'
import {
  ColorControl,
  NumberControl,
  SegmentedControl,
  SelectControl,
  TextControl,
  ToggleControl,
} from '../InspectorControls'
import { OptionListEditor } from '../OptionListEditor'
import { StandardStyleGroup } from '../StandardGroups'
import { Section, WriteConfirmFields } from './DesignFields'
import type { TypeDesignProps } from './widget-design.types'

export function SelectionControlDesign({
  widget,
  onConfigChange,
  onChange,
  projectId,
  layout,
  effects,
}: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const options = readOptions(config.options)
  const isRadio = widget.type.toUpperCase().includes('RADIO')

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
        <Section id="options" title={t('designer.inspector.groups.options')}>
          <OptionListEditor options={options} onChange={(next) => onConfigChange({ options: next })} />
          {options.length > 0 && (
            <>
              <SegmentedControl
                label={t('designer.inspector.fields.direction')}
                value={configString(config, 'orientation', 'horizontal')}
                options={[
                  { value: 'horizontal', label: t('designer.inspector.direction.horizontal') },
                  { value: 'vertical', label: t('designer.inspector.direction.vertical') },
                ]}
                onChange={(orientation) => onConfigChange({ orientation })}
              />
              <NumberControl
                label={t('designer.inspector.fields.gap')}
                value={configNumber(config, 'gap', 16)}
                min={0}
                max={64}
                unit="px"
                onChange={(gap) => onConfigChange({ gap })}
              />
            </>
          )}
        </Section>
        <Section id="data" title={t('designer.inspector.groups.designData')}>
          <InlineTagBinding
            widget={widget}
            property="value"
            label={t('designer.properties.bindingTag')}
            projectId={projectId}
            showMode
            onBindingsChange={(bindings) => onChange({ bindings })}
          />
          {options.length > 0 ? (
            <SelectControl
              label={t('designer.properties.value')}
              value={String(config.value ?? options[0]?.value ?? '')}
              options={options.filter((option) => option.value !== '')}
              onChange={(value) => onConfigChange({ value })}
            />
          ) : (
            <ToggleControl
              label={t('designer.inspector.fields.checked')}
              value={config.value === true}
              onChange={(value) => onConfigChange({ value })}
            />
          )}
          <WriteConfirmFields config={config} onConfigChange={onConfigChange} />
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
            <NumberControl
              label={t('designer.properties.size')}
              value={Math.round(Math.min(widget.width, widget.height))}
              min={10}
              max={512}
              unit="px"
              onChange={(boxSize) => {
                onChange({ width: boxSize, height: boxSize })
                onConfigChange({ boxSize, size: boxSize })
              }}
            />
            <ColorControl
              label={t('designer.inspector.fields.activeColor')}
              value={configString(config, 'activeColor', configString(config, 'checkedColor', HMI_COLORS.accent))}
              onChange={(activeColor) => onConfigChange({ activeColor, checkedColor: activeColor })}
            />
            <ColorControl
              label={t('designer.inspector.fields.inactiveColor')}
              value={configString(config, 'inactiveColor', configString(config, 'uncheckedColor', HMI_COLORS.neutral))}
              onChange={(inactiveColor) => onConfigChange({ inactiveColor, uncheckedColor: inactiveColor })}
            />
            <ColorControl
              label={t('designer.inspector.fields.checkColor')}
              value={configString(
                config,
                'checkColor',
                configString(
                  config,
                  'dotColor',
                  isRadio ? configString(config, 'activeColor', HMI_COLORS.accent) : '#ffffff',
                ),
              )}
              onChange={(checkColor) => onConfigChange({ checkColor, dotColor: checkColor })}
            />
            <ColorControl
              label={t('designer.properties.labelColor')}
              value={configString(config, 'labelColor', '#334155')}
              onChange={(labelColor) => onConfigChange({ labelColor })}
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
