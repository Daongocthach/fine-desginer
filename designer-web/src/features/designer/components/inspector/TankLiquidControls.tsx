import { useTranslation } from 'react-i18next'
import {
  SCADA_LEVEL_DISPLAYS,
  SCADA_TANK_DEFAULTS,
  SCADA_TANK_KEYS,
  type ScadaLevelDisplay,
} from '@/features/widgets/constants/scada-tank-body.constants'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import { isTankBodyLiquidOn, readTankLiquid, scadaTankBody } from '@/features/widgets/utils/scada-tank-body.utils'
import { scadaLevelWindow } from '@/features/widgets/utils/scada-tank-level.utils'
import {
  ColorControl,
  InspectorHint,
  NumberControl,
  SegmentedControl,
  TextControl,
  ToggleControl,
} from './InspectorControls'

interface TankLiquidControlsProps {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
}

function colorOf(config: WidgetConfig, key: string): string | undefined {
  return typeof config[key] === 'string' ? (config[key] as string) : undefined
}

/**
 * Liquid in the tank body (with the level on): surface wave, high/low thresholds that recolor
 * the liquid, rising/falling arrow, value badge and scale.
 */
export function TankLiquidControls({ widget, onConfigChange }: TankLiquidControlsProps) {
  const { t } = useTranslation()
  const config = widget.config
  const body = scadaTankBody(config.symbol)
  if (!body) return null
  const on = isTankBodyLiquidOn(config)
  const settings = readTankLiquid(config)
  const key = (name: string) => `designer.properties.tankLiquid.${name}`
  const span = settings.max - settings.min
  return (
    <>
      {scadaLevelWindow(config.symbol) && (
        <ToggleControl
          label={t(key('body'))}
          value={on}
          onChange={(value) => onConfigChange({ [SCADA_TANK_KEYS.body]: value })}
        />
      )}
      {on && (
        <>
          <ToggleControl
            label={t(key('wave'))}
            value={settings.wave}
            onChange={(value) => onConfigChange({ [SCADA_TANK_KEYS.wave]: value })}
          />
          {!body.cover && (
            <NumberControl
              label={t(key('opacity'))}
              value={Math.round(settings.opacity * 100)}
              min={10}
              max={100}
              step={5}
              unit="%"
              onChange={(value) => onConfigChange({ [SCADA_TANK_KEYS.opacity]: value / 100 })}
            />
          )}
          <ToggleControl
            label={t(key('high'))}
            value={settings.highFraction !== undefined}
            onChange={(value) =>
              onConfigChange({ [SCADA_TANK_KEYS.high]: value ? settings.min + span * 0.9 : undefined })
            }
          />
          {settings.highFraction !== undefined && (
            <>
              <NumberControl
                label={t(key('highValue'))}
                value={Number(config[SCADA_TANK_KEYS.high])}
                onChange={(value) => onConfigChange({ [SCADA_TANK_KEYS.high]: value })}
              />
              <ColorControl
                label={t(key('highColor'))}
                value={colorOf(config, SCADA_TANK_KEYS.highColor)}
                fallback={SCADA_TANK_DEFAULTS.highColor}
                onChange={(color) => onConfigChange({ [SCADA_TANK_KEYS.highColor]: color })}
                onClear={() => onConfigChange({ [SCADA_TANK_KEYS.highColor]: undefined })}
              />
            </>
          )}
          <ToggleControl
            label={t(key('low'))}
            value={settings.lowFraction !== undefined}
            onChange={(value) =>
              onConfigChange({ [SCADA_TANK_KEYS.low]: value ? settings.min + span * 0.1 : undefined })
            }
          />
          {settings.lowFraction !== undefined && (
            <>
              <NumberControl
                label={t(key('lowValue'))}
                value={Number(config[SCADA_TANK_KEYS.low])}
                onChange={(value) => onConfigChange({ [SCADA_TANK_KEYS.low]: value })}
              />
              <ColorControl
                label={t(key('lowColor'))}
                value={colorOf(config, SCADA_TANK_KEYS.lowColor)}
                fallback={SCADA_TANK_DEFAULTS.lowColor}
                onChange={(color) => onConfigChange({ [SCADA_TANK_KEYS.lowColor]: color })}
                onClear={() => onConfigChange({ [SCADA_TANK_KEYS.lowColor]: undefined })}
              />
            </>
          )}
          <ToggleControl
            label={t(key('trend'))}
            value={settings.trend}
            onChange={(value) => onConfigChange({ [SCADA_TANK_KEYS.trend]: value })}
          />
          <SegmentedControl<ScadaLevelDisplay>
            label={t(key('display'))}
            value={settings.display}
            options={SCADA_LEVEL_DISPLAYS.map((value) => ({ value, label: t(key(`displays.${value}`)) }))}
            onChange={(value) => onConfigChange({ [SCADA_TANK_KEYS.display]: value })}
          />
          {body.readout && (
            <TextControl
              label={t(key('title'))}
              value={settings.title}
              placeholder="LT-101"
              commitOnBlur
              onChange={(value) => onConfigChange({ [SCADA_TANK_KEYS.title]: value })}
            />
          )}
          {settings.display === 'value' && (
            <>
              <TextControl
                label={t(key('unit'))}
                value={settings.unit}
                placeholder="m, m³, %"
                commitOnBlur
                onChange={(value) => onConfigChange({ [SCADA_TANK_KEYS.unit]: value })}
              />
              <NumberControl
                label={t(key('decimals'))}
                value={settings.decimals}
                min={0}
                max={4}
                onChange={(value) => onConfigChange({ [SCADA_TANK_KEYS.decimals]: value })}
              />
            </>
          )}
          <ToggleControl
            label={t(key('scale'))}
            value={settings.scale}
            onChange={(value) => onConfigChange({ [SCADA_TANK_KEYS.scale]: value })}
          />
          <InspectorHint>{t(key('hint'))}</InspectorHint>
        </>
      )}
    </>
  )
}
