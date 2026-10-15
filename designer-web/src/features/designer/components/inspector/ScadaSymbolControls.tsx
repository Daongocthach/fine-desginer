import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { enableScadaStretch } from '@/features/widgets/utils/scada-defaults.utils'
import {
  PIPE_CAP_SIZE_KEY,
  PIPE_LIMITS,
  PIPE_OUTLINE_WIDTH_KEY,
  PIPE_THICKNESS_KEY,
  RESIZE_MODE_KEY,
  isStretchSymbol,
  pipeAxisKey,
  pipeFrameForGeometry,
  planScadaStretch,
  resolvePipeGeometry,
  scadaResizeModeOf,
  scadaStretchSpec,
  type ScadaResizeMode,
} from '@/features/widgets/utils/scada-stretch.utils'
import { SCADA_ZONE_CONFIG_KEYS, type ScadaColorZone } from '@/features/widgets/utils/scada-svg.utils'
import {
  scadaSymbol,
  scadaSymbolHeight,
  scadaSymbolZones,
  scadaZoneOriginalColor,
} from '@/features/widgets/utils/scada-symbols.utils'
import {
  MAX_SCADA_LEVEL_MS,
  SCADA_LEVEL_COLOR_KEY,
  SCADA_LEVEL_KEY,
  SCADA_LEVEL_MAX_KEY,
  SCADA_LEVEL_MIN_KEY,
  SCADA_LEVEL_MS_KEY,
  isScadaLevelEnabled,
  scadaLevelKeys,
  scadaLevelView,
  scadaLevelDuration,
  supportsScadaLevel,
} from '@/features/widgets/utils/scada-tank-level.utils'
import {
  ColorControl,
  InspectorHint,
  NumberControl,
  SegmentedControl,
  TextControl,
  ToggleControl,
} from './InspectorControls'
import { tankTitle } from '@/features/widgets/utils/scada-tank-body.utils'
import { TankLiquidControls } from './TankLiquidControls'
import { SCADA_TANK_KEYS } from '@/features/widgets/constants/scada-tank-body.constants'

interface ScadaControlsProps {
  widget: DesignerWidget
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
}

const ZONE_LABEL_KEYS: Readonly<Record<ScadaColorZone, string>> = {
  primary: 'designer.properties.scadaZonePrimary',
  secondary: 'designer.properties.scadaZoneSecondary',
  outline: 'designer.properties.scadaZoneOutline',
  status: 'designer.properties.scadaZoneStatus',
}

/** One color field per zone the symbol really has, plus restoring the colors of the asset. */
export function ScadaColorControls({ widget, onConfigChange }: Pick<ScadaControlsProps, 'widget' | 'onConfigChange'>) {
  const { t } = useTranslation()
  const config = widget.config
  const zones = scadaSymbolZones(config.symbol)
  if (zones.length === 0) return null
  const changed = zones.some((zone) => typeof config[SCADA_ZONE_CONFIG_KEYS[zone]] === 'string')
  return (
    <>
      {zones.map((zone) => {
        const key = SCADA_ZONE_CONFIG_KEYS[zone]
        const original = scadaZoneOriginalColor(config.symbol, zone) ?? '#FFFFFF'
        const value = typeof config[key] === 'string' ? (config[key] as string) : undefined
        return (
          <ColorControl
            alpha
            key={zone}
            label={t(ZONE_LABEL_KEYS[zone])}
            value={value}
            fallback={original}
            onChange={(color) => onConfigChange({ [key]: color })}
            onClear={() => onConfigChange({ [key]: undefined })}
          />
        )
      })}
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="w-full"
        disabled={!changed || widget.locked === true}
        onClick={() =>
          onConfigChange(Object.fromEntries(zones.map((zone) => [SCADA_ZONE_CONFIG_KEYS[zone], undefined])))
        }
      >
        {t('designer.properties.scadaRestoreColors')}
      </Button>
    </>
  )
}

const LEVEL_KEYS = [
  SCADA_LEVEL_KEY,
  SCADA_LEVEL_MIN_KEY,
  SCADA_LEVEL_MAX_KEY,
  SCADA_LEVEL_MS_KEY,
  SCADA_LEVEL_COLOR_KEY,
] as const

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/** Moving liquid level of a tank symbol: value and range (min–max), speed and liquid color. */
export function ScadaLevelControls({ widget, onConfigChange }: Pick<ScadaControlsProps, 'widget' | 'onConfigChange'>) {
  const { t } = useTranslation()
  const config = widget.config
  if (!supportsScadaLevel(config.symbol)) return null
  // Template / migrated tanks keep their level in `value` and `min` / `max`.
  const keys = scadaLevelKeys(config)
  const view = scadaLevelView(config)
  const linked = keys.value !== SCADA_LEVEL_KEY
  const enabled = linked || isScadaLevelEnabled(config)
  return (
    <>
      <TextControl
        label={t('designer.properties.tankLiquid.tankTitle')}
        value={tankTitle(config)}
        commitOnBlur
        onChange={(value) => onConfigChange({ scadaTankTitle: value })}
      />
      <ToggleControl
        label={t('designer.properties.scadaLevelEnabled')}
        value={enabled}
        onChange={(on) =>
          onConfigChange(
            on
              ? // A newly enabled level fills the tank body too.
                {
                  [SCADA_LEVEL_KEY]: numberOr(config[SCADA_LEVEL_KEY], 50),
                  [SCADA_LEVEL_MIN_KEY]: numberOr(config[SCADA_LEVEL_MIN_KEY], 0),
                  [SCADA_LEVEL_MAX_KEY]: numberOr(config[SCADA_LEVEL_MAX_KEY], 100),
                  [SCADA_TANK_KEYS.body]: true,
                }
              : Object.fromEntries(
                  [...LEVEL_KEYS, ...Object.values(SCADA_TANK_KEYS), 'iconLevelProperty', 'iconLevelColorProperty'].map(
                    (key) => [key, undefined],
                  ),
                ),
          )
        }
      />
      {!enabled && <InspectorHint>{t('designer.properties.scadaLevelOffHint')}</InspectorHint>}
      {enabled && (
        <>
          <NumberControl
            label={t('designer.properties.scadaLevelValue')}
            value={numberOr(Number(view[SCADA_LEVEL_KEY]), 0)}
            onChange={(value) => onConfigChange({ [keys.value]: value })}
          />
          <div className="grid grid-cols-2 gap-x-2">
            <NumberControl
              label={t('designer.properties.scadaLevelMin')}
              value={numberOr(Number(view[SCADA_LEVEL_MIN_KEY] ?? 0), 0)}
              onChange={(value) => onConfigChange({ [keys.min]: value })}
            />
            <NumberControl
              label={t('designer.properties.scadaLevelMax')}
              value={numberOr(Number(view[SCADA_LEVEL_MAX_KEY] ?? 100), 100)}
              onChange={(value) => onConfigChange({ [keys.max]: value })}
            />
          </div>
          <InspectorHint>{t('designer.properties.scadaLevelRangeHint')}</InspectorHint>
          <NumberControl
            label={t('designer.properties.scadaLevelMs')}
            value={scadaLevelDuration(config)}
            min={0}
            max={MAX_SCADA_LEVEL_MS}
            step={100}
            unit="ms"
            onChange={(value) => onConfigChange({ [SCADA_LEVEL_MS_KEY]: value })}
          />
          <ColorControl
            alpha
            label={t('designer.properties.scadaLevelColor')}
            value={
              typeof config[SCADA_LEVEL_COLOR_KEY] === 'string' ? (config[SCADA_LEVEL_COLOR_KEY] as string) : undefined
            }
            fallback="#1EC1F4"
            onChange={(color) => onConfigChange({ [SCADA_LEVEL_COLOR_KEY]: color })}
            onClear={() => onConfigChange({ [SCADA_LEVEL_COLOR_KEY]: undefined })}
          />
          <TankLiquidControls widget={{ ...widget, config: view }} onConfigChange={onConfigChange} />
        </>
      )}
    </>
  )
}

/**
 * Resize behavior of a SCADA symbol. A pipe can be stretched: its length is the long side of the
 * frame, and thickness, connector size and outline width are set here and never follow the length.
 */
export function ScadaSizeControls({ widget, onChange, onConfigChange }: ScadaControlsProps) {
  const { t } = useTranslation()
  const config = widget.config
  const spec = scadaStretchSpec(config.symbol)
  const symbol = scadaSymbol(config.symbol)
  const mode: ScadaResizeMode = scadaResizeModeOf(config) ?? 'free'
  const locked = widget.locked === true
  const options: Array<{ value: ScadaResizeMode; label: string }> = [
    { value: 'keepRatio', label: t('designer.properties.scadaResizeKeepRatio') },
    { value: 'free', label: t('designer.properties.scadaResizeFree') },
    ...(spec ? [{ value: 'stretch' as const, label: t('designer.properties.scadaResizeStretch') }] : []),
  ]

  const changeMode = (next: ScadaResizeMode) => {
    if (next === mode || locked) return
    if (next === 'stretch') {
      const enabled = enableScadaStretch(widget)
      if (enabled) onChange({ ...enabled.frame, config: enabled.config })
      return
    }
    if (mode === 'stretch') {
      // Leaving smart resize: the frame goes back to the proportions of the drawing.
      onChange({
        height: scadaSymbolHeight(config.symbol, widget.width),
        config: omitPipeKeys({ ...config, [RESIZE_MODE_KEY]: next }),
      })
      return
    }
    onConfigChange({ [RESIZE_MODE_KEY]: next })
  }

  const stretching = spec && symbol && isStretchSymbol(config)
  const geometry = stretching ? resolvePipeGeometry(spec, config, widget, symbol) : undefined
  const minLength = spec && geometry ? planScadaStretch(spec, geometry).minLength : 0

  // Thickness and connector size set the short side of the frame; the length is not touched.
  const changeGeometry = (patch: Partial<{ thickness: number; capSize: number }>, configPatch: WidgetConfig) => {
    if (!spec || !geometry) return
    const frame = pipeFrameForGeometry(spec, { ...geometry, ...patch }, widget)
    onChange({ ...frame, config: { ...config, ...configPatch } })
  }

  return (
    <>
      <SegmentedControl
        label={t('designer.properties.scadaResizeMode')}
        value={mode}
        options={options}
        onChange={changeMode}
      />
      {stretching && geometry && (
        <>
          <NumberControl
            label={t('designer.properties.pipeLength')}
            value={Math.round(widget[pipeAxisKey(spec)])}
            min={minLength}
            max={5000}
            unit="px"
            onChange={(length) => onChange({ [pipeAxisKey(spec)]: Math.max(minLength, length) })}
          />
          <InspectorHint>{t('designer.properties.pipeLengthMin', { min: minLength })}</InspectorHint>
          <NumberControl
            label={t('designer.properties.pipeThickness')}
            value={Math.round(geometry.thickness * 10) / 10}
            min={PIPE_LIMITS.thickness.min}
            max={PIPE_LIMITS.thickness.max}
            unit="px"
            onChange={(thickness) => {
              // The connector keeps its own size unless it was following the thickness.
              changeGeometry({ thickness }, { [PIPE_THICKNESS_KEY]: thickness, [PIPE_CAP_SIZE_KEY]: geometry.capSize })
            }}
          />
          <NumberControl
            label={t('designer.properties.pipeCapSize')}
            value={Math.round(geometry.capSize * 10) / 10}
            min={PIPE_LIMITS.capSize.min}
            max={PIPE_LIMITS.capSize.max}
            unit="px"
            onChange={(capSize) =>
              changeGeometry({ capSize }, { [PIPE_THICKNESS_KEY]: geometry.thickness, [PIPE_CAP_SIZE_KEY]: capSize })
            }
          />
          {spec.constantOutline && (
            <NumberControl
              label={t('designer.properties.pipeOutlineWidth')}
              value={geometry.outlineWidth}
              min={PIPE_LIMITS.outlineWidth.min}
              max={PIPE_LIMITS.outlineWidth.max}
              step={0.5}
              unit="px"
              onChange={(outlineWidth) =>
                onConfigChange({
                  [PIPE_THICKNESS_KEY]: geometry.thickness,
                  [PIPE_CAP_SIZE_KEY]: geometry.capSize,
                  [PIPE_OUTLINE_WIDTH_KEY]: outlineWidth,
                })
              }
            />
          )}
        </>
      )}
    </>
  )
}

function omitPipeKeys(config: WidgetConfig): WidgetConfig {
  const next = { ...config }
  delete next[PIPE_THICKNESS_KEY]
  delete next[PIPE_CAP_SIZE_KEY]
  delete next[PIPE_OUTLINE_WIDTH_KEY]
  return next
}
