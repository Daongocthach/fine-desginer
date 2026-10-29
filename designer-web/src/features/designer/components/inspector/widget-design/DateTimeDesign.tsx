import { useTranslation } from 'react-i18next'
import { DATE_TIME_FORMAT_PRESETS, DEFAULT_DATE_TIME_FORMAT } from '@/features/widgets/utils/date-time-widget.utils'
import { configNumber, configString } from '../../../utils/inspector.utils'
import { InspectorSection } from '../../InspectorSection'
import { DesignGroup } from '../DesignGroup'
import { ColorControl, NumberControl, SelectControl, TextControl, ToggleControl } from '../InspectorControls'
import { StandardEffectsGroup, StandardLayoutGroup, StandardStyleGroup } from '../StandardGroups'
import type { TypeDesignProps } from './widget-design.types'

export function DateTimeDesign({ widget, widgets, onChange, onConfigChange }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const timeSource = configString(config, 'timeSource', 'realtime')
  const currentFormat = configString(config, 'format', DEFAULT_DATE_TIME_FORMAT)
  const isCustomFormat = currentFormat === 'custom' || !DATE_TIME_FORMAT_PRESETS.some((p) => p.value === currentFormat)
  const formatSelectValue = isCustomFormat ? 'custom' : currentFormat
  const layoutMode = configString(config, 'layout', currentFormat === 'stacked' ? 'stacked' : 'inline')

  return (
    <>
      <DesignGroup kind="content">
        <SelectControl
          label={t('designer.properties.timeSource')}
          value={timeSource}
          options={[
            { value: 'realtime', label: t('designer.properties.timeSourceRealtime') },
            { value: 'custom', label: t('designer.properties.timeSourceCustom') },
          ]}
          onChange={(source) => onConfigChange({ timeSource: source })}
        />

        {timeSource === 'custom' && (
          <TextControl
            label={t('designer.properties.customTime')}
            value={configString(config, 'customTime')}
            placeholder="2026-10-09 14:30:00"
            onChange={(val) => onConfigChange({ customTime: val })}
          />
        )}

        <SelectControl
          label={t('designer.properties.dateFormat')}
          value={formatSelectValue}
          options={DATE_TIME_FORMAT_PRESETS.map((p) => ({
            value: p.value,
            label:
              p.value === 'custom'
                ? t('designer.properties.formatCustom')
                : p.value === 'stacked'
                  ? t('designer.properties.formatStacked')
                  : p.label,
          }))}
          onChange={(newFormat) => {
            if (newFormat === 'custom') {
              onConfigChange({ format: 'custom', customFormat: config.customFormat || currentFormat })
            } else if (newFormat === 'stacked') {
              onConfigChange({ format: 'stacked', layout: 'stacked' })
            } else {
              onConfigChange({ format: newFormat, layout: 'inline' })
            }
          }}
        />

        {formatSelectValue === 'custom' && (
          <>
            <TextControl
              label={t('designer.properties.customFormat')}
              value={configString(config, 'customFormat', currentFormat !== 'custom' ? currentFormat : '')}
              placeholder="HH:mm:ss DD/MM/YYYY"
              onChange={(val) => onConfigChange({ format: 'custom', customFormat: val })}
            />
          </>
        )}

        <SelectControl
          label={t('designer.properties.layout')}
          value={layoutMode}
          options={[
            { value: 'inline', label: t('designer.properties.layoutInline') },
            { value: 'stacked', label: t('designer.properties.layoutStacked') },
          ]}
          onChange={(layout) => onConfigChange({ layout })}
        />

        <SelectControl
          label={t('designer.properties.textAlign')}
          value={configString(config, 'textAlign', 'center')}
          options={[
            { value: 'left', label: t('designer.properties.alignLeft') },
            { value: 'center', label: t('designer.properties.alignCenter') },
            { value: 'right', label: t('designer.properties.alignRight') },
          ]}
          onChange={(align) => onConfigChange({ textAlign: align })}
        />
      </DesignGroup>

      <StandardLayoutGroup widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />

      <StandardStyleGroup
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        typography={
          <InspectorSection id="dateTimeTypography" title={t('designer.properties.typography')}>
            <NumberControl
              label={t('designer.properties.fontSize')}
              value={configNumber(config, 'fontSize', 14)}
              min={9}
              max={72}
              unit="px"
              onChange={(fontSize) => onConfigChange({ fontSize })}
            />
            <ColorControl
              alpha
              label={t('designer.properties.textColor')}
              value={typeof config.textColor === 'string' ? config.textColor : undefined}
              fallback="#334155"
              onChange={(textColor) => onConfigChange({ textColor })}
              onClear={() => onConfigChange({ textColor: undefined })}
            />
            <ToggleControl
              label={t('designer.properties.bold')}
              value={config.bold === true}
              onChange={(bold) => onConfigChange({ bold })}
            />
          </InspectorSection>
        }
      />

      <StandardEffectsGroup widget={widget} onConfigChange={onConfigChange} />
    </>
  )
}
