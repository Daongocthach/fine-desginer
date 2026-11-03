import { useTranslation } from 'react-i18next'
import { DATE_TIME_FORMAT_PRESETS, DEFAULT_DATE_TIME_FORMAT } from '@/features/widgets/utils/date-time-widget.utils'
import { configString } from '../../../utils/inspector.utils'
import { SelectControl, TextControl } from '../InspectorControls'
import { GeometrySection } from './GeometrySection'
import { AdvancedStyleSection } from './AdvancedStyleSection'
import { TextStyleSections } from './TextStyleSections'
import { AdvancedGeometryFields, Section } from './DesignFields'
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
      <Section flat hideTitle id="content" title={t('designer.inspector.groups.content')}>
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
      </Section>

      <TextStyleSections
        config={{ ...config, fontWeight: config.bold === true ? 700 : 400 }}
        onConfigChange={({ fontWeight, ...patch }) =>
          onConfigChange(typeof fontWeight !== 'number' ? patch : { ...patch, bold: fontWeight >= 700 })
        }
        colorKey="textColor"
        colorFallback="#334155"
        sizeFallback={14}
        paragraph={false}
        decoration={false}
      />
      <GeometrySection ratioLock widget={widget} widgets={widgets} onChange={onChange} />
      <AdvancedStyleSection widget={widget} onChange={onChange} onConfigChange={onConfigChange}>
        <AdvancedGeometryFields widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      </AdvancedStyleSection>
    </>
  )
}
