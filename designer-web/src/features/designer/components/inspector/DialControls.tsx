import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { DIAL_KEYS, DIAL_STYLES, type DialStyle } from '@/features/widgets/constants/scada-dial.constants'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { readDialSettings } from '@/features/widgets/utils/scada-dial.utils'
import {
  ColorControl,
  InspectorHint,
  NumberControl,
  SelectControl,
  TextControl,
  ToggleControl,
} from './InspectorControls'

interface DialControlsProps {
  widget: DesignerWidget
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
}

/** Dial gauge face: value, min–max and unit, readout, thresholds and look. */
export function DialControls({ widget, onChange, onConfigChange }: DialControlsProps) {
  const { t } = useTranslation()
  const config = widget.config
  const settings = readDialSettings(config)
  const key = (name: string) => `designer.properties.dial.${name}`
  const span = settings.max - settings.min
  return (
    <>
      <SelectControl<DialStyle>
        label={t(key('style'))}
        value={settings.style.id}
        options={DIAL_STYLES.map((style) => ({
          value: style.id,
          label: t(`designer.palette.iconDialog.dialStyles.${style.id}`),
        }))}
        onChange={(gaugeStyle) => {
          const next = DIAL_STYLES.find((style) => style.id === gaugeStyle)
          // The semicircle is lower than the round faces: the frame follows.
          onChange({
            ...(next ? { height: Math.round((widget.width * next.height) / next.width) } : {}),
            config: { ...config, [DIAL_KEYS.style]: gaugeStyle },
          })
        }}
      />
      <NumberControl
        label={t(key('value'))}
        value={settings.value ?? settings.min}
        onChange={(value) => onConfigChange({ [DIAL_KEYS.value]: value })}
      />
      <div className="grid grid-cols-2 gap-x-2">
        <NumberControl
          label={t(key('min'))}
          value={settings.min}
          onChange={(value) => onConfigChange({ [DIAL_KEYS.min]: value })}
        />
        <NumberControl
          label={t(key('max'))}
          value={settings.max}
          onChange={(value) => onConfigChange({ [DIAL_KEYS.max]: value })}
        />
      </div>
      <TextControl
        label={t(key('unit'))}
        value={settings.unit}
        placeholder="bar, °C, %, m³/h"
        commitOnBlur
        onChange={(unit) => onConfigChange({ [DIAL_KEYS.unit]: unit })}
      />
      <NumberControl
        label={t(key('decimals'))}
        value={settings.decimals}
        min={0}
        max={4}
        onChange={(decimals) => onConfigChange({ [DIAL_KEYS.decimals]: decimals })}
      />
      <NumberControl
        label={t(key('majorTicks'))}
        value={settings.majorTicks}
        min={2}
        max={12}
        onChange={(ticks) => onConfigChange({ [DIAL_KEYS.majorTicks]: ticks })}
      />
      <TextControl
        label={t(key('label'))}
        value={settings.label}
        placeholder="PT-201"
        commitOnBlur
        onChange={(label) => onConfigChange({ [DIAL_KEYS.label]: label })}
      />
      <ColorControl
        label={t(key('unitColor'))}
        value={settings.unitColor}
        fallback={settings.style.id === 'dark' ? '#f8fafc' : '#0f172a'}
        onChange={(color) => onConfigChange({ [DIAL_KEYS.unitColor]: color })}
        onClear={() => onConfigChange({ [DIAL_KEYS.unitColor]: undefined })}
      />
      <ToggleControl
        label={t(key('low'))}
        value={settings.low !== undefined}
        onChange={(on) => onConfigChange({ [DIAL_KEYS.low]: on ? settings.min + span * 0.2 : undefined })}
      />
      {settings.low !== undefined && (
        <NumberControl
          label={t(key('lowValue'))}
          value={settings.low}
          onChange={(value) => onConfigChange({ [DIAL_KEYS.low]: value })}
        />
      )}
      <ToggleControl
        label={t(key('high'))}
        value={settings.high !== undefined}
        onChange={(on) => onConfigChange({ [DIAL_KEYS.high]: on ? settings.min + span * 0.8 : undefined })}
      />
      {settings.high !== undefined && (
        <NumberControl
          label={t(key('highValue'))}
          value={settings.high}
          onChange={(value) => onConfigChange({ [DIAL_KEYS.high]: value })}
        />
      )}
      <ColorControl
        label={t(key('needleColor'))}
        value={settings.needleColor}
        fallback="#dc2626"
        onChange={(color) => onConfigChange({ [DIAL_KEYS.needleColor]: color })}
        onClear={() => onConfigChange({ [DIAL_KEYS.needleColor]: undefined })}
      />
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="w-full"
        disabled={widget.locked === true}
        onClick={() => onChange({ height: Math.round((widget.width * settings.style.height) / settings.style.width) })}
      >
        {t('designer.properties.restoreAspectRatio')}
      </Button>
      <InspectorHint>{t(key('hint'))}</InspectorHint>
    </>
  )
}
