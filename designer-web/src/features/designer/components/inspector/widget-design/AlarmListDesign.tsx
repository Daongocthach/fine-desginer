import { useTranslation } from 'react-i18next'
import { configNumber, configString, hasShadowEffect } from '../../../utils/inspector.utils'
import { DesignGroup } from '../DesignGroup'
import { NumberControl, SelectControl, TextControl, ToggleControl } from '../InspectorControls'
import { StandardStyleGroup } from '../StandardGroups'
import { Section } from './DesignFields'
import type { TypeDesignProps } from './widget-design.types'

/** ALARM_LIST: alarms of the alarm engine (server) or rows of a bound tag. */
export function AlarmListDesign({ widget, onConfigChange, onChange, layout, effects }: TypeDesignProps) {
  const { t } = useTranslation()
  const config = widget.config
  const server = config.source === 'server'
  return (
    <>
      <DesignGroup kind="content">
        <Section id="alarms" title={t('designer.inspector.groups.alarms')}>
          <SelectControl
            label={t('designer.inspector.fields.alarmSource')}
            value={server ? 'server' : 'tag'}
            options={[
              { value: 'server', label: t('designer.inspector.fields.alarmSourceServer') },
              { value: 'tag', label: t('designer.inspector.fields.alarmSourceTag') },
            ]}
            onChange={(source) => onConfigChange({ source: source === 'server' ? 'server' : undefined })}
          />
          {server && (
            <>
              <SelectControl
                label={t('designer.inspector.fields.alarmView')}
                value={config.alarmView === 'history' ? 'history' : 'active'}
                options={[
                  { value: 'active', label: t('designer.inspector.fields.alarmViewActive') },
                  { value: 'history', label: t('designer.inspector.fields.alarmViewHistory') },
                ]}
                onChange={(alarmView) => onConfigChange({ alarmView: alarmView === 'history' ? 'history' : undefined })}
              />
              <TextControl
                enableSymbols
                label={t('designer.properties.title')}
                value={configString(config, 'title')}
                onChange={(title) => onConfigChange({ title: title || undefined })}
              />
              <NumberControl
                label={t('designer.inspector.fields.maxRows')}
                value={configNumber(config, 'maxRows', 200)}
                min={1}
                max={1000}
                onChange={(maxRows) => onConfigChange({ maxRows })}
              />
              <ToggleControl
                label={t('designer.inspector.fields.allowAck')}
                value={config.allowAck !== false}
                onChange={(allowAck) => onConfigChange({ allowAck: allowAck ? undefined : false })}
              />
              <ToggleControl
                label={t('designer.inspector.fields.blinkUnacked')}
                value={config.blinkUnacked !== false}
                onChange={(blink) => onConfigChange({ blinkUnacked: blink ? undefined : false })}
              />
            </>
          )}
        </Section>
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      <StandardStyleGroup widget={widget} onChange={onChange} onConfigChange={onConfigChange} />
      <DesignGroup kind="effects" configured={hasShadowEffect(config)}>
        {effects}
      </DesignGroup>
    </>
  )
}
