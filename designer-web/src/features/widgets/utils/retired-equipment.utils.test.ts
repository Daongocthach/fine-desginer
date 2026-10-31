import { describe, expect, it } from 'vitest'
import {
  migrateLegacyScadaSymbol,
  migrateLegacySvgPipe,
  migrateRetiredEquipment,
  RETIRED_EQUIPMENT_TYPES,
} from './retired-equipment.utils'
import { normalizeWidget } from './widget-model.utils'
import { resolveIconConfig } from './icon-presentation.utils'
import { scadaLevelFraction } from './scada-tank-level.utils'
import { widgetRegistry } from '../components/widget-registry'

const widget = (type: string, config: Record<string, unknown> = {}) => ({
  id: 'w1',
  screenId: 's1',
  parentWidgetId: 'parent',
  type,
  name: 'Equipment',
  x: 12,
  y: 24,
  width: 150,
  height: 240,
  rotation: 15,
  zIndex: 3,
  visible: false,
  locked: true,
  config: { label: 'LT201', custom: { keep: true }, ...config } as Record<string, unknown>,
  bindings: [
    {
      id: 'b1',
      widgetId: 'w1',
      property: 'value',
      tagId: 'tag1',
      bindingType: 'READ' as const,
      transform: { multiplier: 2, offset: 4 },
    },
  ],
  actions: [{ id: 'a1', event: 'CLICK', action: 'WRITE_TAG', target: 'tag2', config: { value: true } }],
})

const EQUIPMENT_TYPES = RETIRED_EQUIPMENT_TYPES.slice(0, RETIRED_EQUIPMENT_TYPES.indexOf('CIRCUIT_BREAKER') + 1)

describe('retired equipment conversion', () => {
  it('opens retired dashboards as a standard paginated tag table', () => {
    const source = widget('OPC_UA_DASHBOARD', { title: 'Live' })
    const result = normalizeWidget(source)
    expect(result.type).toBe('TAG_TABLE')
    expect(result.config).toMatchObject({ title: 'Live', rowSource: 'tags', pageSize: 20 })
    expect(result.id).toBe(source.id)
    expect(result.bindings).toEqual(source.bindings)
    expect(widgetRegistry.OPC_UA_DASHBOARD).toBeUndefined()
  })
  it.each(EQUIPMENT_TYPES)('converts %s to ICON without losing data', (type) => {
    const source = widget(type)
    const result = migrateRetiredEquipment(source)
    expect(result.type).toBe('ICON')
    expect(result.config).toMatchObject(source.config)
    const { type: oldType, config: oldConfig, ...unchanged } = source
    expect(result).toMatchObject(unchanged)
    expect(result.bindings).toBe(source.bindings)
    expect(result.actions).toBe(source.actions)
    expect(source.type).toBe(oldType)
    expect(source.config).toBe(oldConfig)
    expect(migrateRetiredEquipment(result)).toBe(result)
    expect(widgetRegistry[type]).toBeUndefined()
    expect(JSON.parse(JSON.stringify(result)).config).toEqual(result.config)
  })
  it('normalizes lowercase saved types and replaces their catalog definition', () => {
    const result = normalizeWidget({
      ...widget('tank'),
      definition: { type: 'TANK', propertySchema: { bindable: ['value'] } },
    })
    expect(result.type).toBe('ICON')
    expect(result.definition).toBeUndefined()
    expect(result.bindings?.[0].transform).toEqual({ multiplier: 2, offset: 4 })
  })
  it('keeps unrelated widgets unchanged', () => {
    const source = widget('TEXT')
    expect(migrateRetiredEquipment(source)).toBe(source)
  })
  it('uses the original level binding, range and color for a tank symbol', () => {
    const tank = normalizeWidget(widget('TANK', { min: 0, max: 200, fillColor: '#00ff00' }))
    const config = resolveIconConfig(
      { ...tank.config, value: 50, color: '#ff0000' },
      { value: 50, color: '#ff0000' },
      tank,
    )
    expect(scadaLevelFraction(config)).toBe(0.25)
    expect(config.scadaLevelColor).toBe('#ff0000')
    expect(config.iconDisplayValue).toBe(50)
    expect(tank.bindings?.[0].property).toBe('value')
  })
  it('does not show a stale/static level after a strict reading fails', () => {
    const tank = normalizeWidget(widget('TANK', { strictData: true, value: 70 }))
    const config = resolveIconConfig(tank.config, {}, tank, {
      tag1: { value: 90, quality: 'Bad', timestamp: '', datasourceId: 'ds' },
    })
    expect(scadaLevelFraction(config)).toBe(0)
    expect(config.iconDisplayValue).toBeUndefined()
  })
  it('uses sample data only when sample mode is enabled', () => {
    const icon = normalizeWidget(widget('PUMP', { strictData: true, sampleValue: 'running' }))
    expect(resolveIconConfig(icon.config, {}, icon, undefined, false).color).toBe('#94a3b8')
    expect(resolveIconConfig(icon.config, {}, icon, undefined, true).color).toBe('#22c55e')
  })

  it('keeps breaker state words, alarm precedence and explicit bound color', () => {
    const icon = normalizeWidget(widget('CIRCUIT_BREAKER'))
    expect(resolveIconConfig({ ...icon.config, state: 'closed' }, { state: 'closed' }, icon).color).toBe('#22c55e')
    expect(resolveIconConfig({ ...icon.config, state: 'open' }, { state: 'open' }, icon).color).toBe('#64748b')
    expect(
      resolveIconConfig({ ...icon.config, state: 'closed', alarm: true }, { state: 'closed', alarm: true }, icon).color,
    ).toBe('#ef4444')
    expect(resolveIconConfig({ ...icon.config, alarm: true }, { color: '#123456' }, icon).color).toBe('#123456')
  })
})

const STATUS_DOT = {
  iconSet: 'lucide',
  icon: 'circle-dot',
  iconStatusEnabled: true,
  iconStatusProperty: 'value',
  iconShowStatus: false,
  runningColor: '#22c55e',
  stoppedColor: '#475569',
  noDataColor: '#94a3b8',
}

describe('retired basic widget conversion', () => {
  it.each([
    ['IMAGE_CHANGER', 'IMAGE', {}],
    ['TEXT_INPUT', 'INPUT', { inputType: 'text' }],
    ['NUMERIC_INPUT', 'INPUT', { inputType: 'number' }],
    ['RADIO_GROUP', 'SELECT', {}],
    ['CHECKBOX_GROUP', 'NUMERIC_VALUE', { format: 'text' }],
    ['LED', 'ICON', STATUS_DOT],
    ['INDICATOR', 'ICON', STATUS_DOT],
    ['GAUGE', 'ICON', { iconSet: 'gauge', gaugeLabel: 'LT201' }],
    ['LINEAR_GAUGE', 'PROGRESS_BAR', { unit: '', showValue: true }],
    ['DURATION_DISPLAY', 'NUMERIC_VALUE', { format: 'duration' }],
    ['QUALITY_DISPLAY', 'NUMERIC_VALUE', { format: 'number' }],
  ])('converts %s to %s keeping ids, geometry, bindings and actions', (type, target, overrides) => {
    const base = widget(type)
    const source = { ...base, definition: { type } }
    const result = migrateRetiredEquipment(source)
    expect(result.type).toBe(target)
    expect(result.config).toEqual({ ...source.config, ...overrides })
    const { type: oldType, config: oldConfig, ...unchanged } = base
    expect(result).toMatchObject(unchanged)
    expect(result).not.toHaveProperty('definition')
    expect(result.bindings).toBe(source.bindings)
    expect(result.actions).toBe(source.actions)
    expect(source.type).toBe(oldType)
    expect(source.config).toBe(oldConfig)
    expect(migrateRetiredEquipment(result)).toBe(result)
    expect(widgetRegistry[type]).toBeUndefined()
    expect(widgetRegistry[target]).toBeDefined()
    expect(Object.values(result.config)).not.toContain(undefined)
  })

  it('keeps the LED colors and shows the state text when the old widget did', () => {
    const led = migrateRetiredEquipment(
      widget('led', { colorOn: '#00ff00', colorOff: '#ff0000', colorNoData: '#cccccc', strictData: true }),
    )
    expect(led.type).toBe('ICON')
    expect(led.config).toMatchObject({
      iconShowStatus: true,
      runningColor: '#00ff00',
      stoppedColor: '#ff0000',
      noDataColor: '#cccccc',
    })
    expect(migrateRetiredEquipment(widget('INDICATOR', { showStateText: true })).config.iconShowStatus).toBe(true)
  })

  it('keeps gauge range fields and overrides an existing format', () => {
    const gauge = migrateRetiredEquipment(widget('GAUGE', { min: 5, max: 50, unit: 'bar', decimals: 2 }))
    expect(gauge.config).toMatchObject({ iconSet: 'gauge', gaugeLabel: 'LT201', min: 5, max: 50, unit: 'bar' })
    expect(migrateRetiredEquipment(widget('GAUGE', { label: undefined })).config.gaugeLabel).toBe('')
    expect(migrateRetiredEquipment(widget('LINEAR_GAUGE', { unit: '%' })).config.unit).toBe('%')
    expect(migrateRetiredEquipment(widget('DURATION_DISPLAY', { format: 'x' })).config.format).toBe('duration')
  })

  it('converts props-only (component) widgets into config', () => {
    const result = migrateRetiredEquipment({ type: 'NUMERIC_INPUT', props: { value: 5 } })
    expect(result).toMatchObject({ type: 'INPUT', config: { value: 5, inputType: 'number' } })
  })

  it('keeps equipment and current types unchanged by the new mapping', () => {
    expect(migrateRetiredEquipment(widget('PUMP')).config).toMatchObject({ iconSet: 'lucide', icon: 'rotate-cw' })
    for (const type of ['INPUT', 'IMAGE', 'SELECT', 'NUMERIC_VALUE', 'PROGRESS_BAR', 'ICON']) {
      const source = widget(type)
      expect(migrateRetiredEquipment(source)).toBe(source)
    }
  })
})

describe('retired SCADA library symbols', () => {
  const icon = (symbol: string, extra: Record<string, unknown> = {}) =>
    widget('ICON', { iconSet: 'scada', symbol, ...extra })

  it.each([
    ['centrifugal-pump', 'template-motor-pump'],
    ['pid-compscrew', 'template-motor-pump'],
    ['pid-pipi3', 'template-motor-pump'],
    ['pid-motor', 'template-motor'],
    ['electrical-engine-hp', 'template-motor'],
    ['horizontal-ball-valve', 'template-valve'],
    ['gas-preventer-hp', 'template-valve'],
    ['pool', 'template-raw-water-basin'],
    ['cylindrical-tank', 'template-water-tank'],
    ['small-vertical-separator-hp', 'template-water-tank'],
  ])('replaces %s with %s and keeps colors, level and bindings', (from, to) => {
    const source = icon(from, { scadaColorPrimary: '#2563eb', scadaLevel: 40, scadaResizeMode: 'stretch' })
    const result = migrateLegacyScadaSymbol(source)
    expect(result.config).toMatchObject({ iconSet: 'scada', symbol: to, scadaColorPrimary: '#2563eb', scadaLevel: 40 })
    expect(result.config).not.toHaveProperty('scadaResizeMode')
    expect(result.bindings).toBe(source.bindings)
    expect(result).toMatchObject({ id: 'w1', x: 12, y: 24, width: 150, height: 240 })
  })

  it.each([
    ['horizontal-pipe', 'lr'],
    ['long-vertical-connector-hp', 'tb'],
    ['right-drain-pipe', 'tb'],
    ['bottom-right-elbow-pipe', 'rb'],
    ['left-top-elbow-connector-hp', 'lt'],
    ['top-tee-pipe', 'lrt'],
    ['left-tee-connector-hp', 'tbl'],
    ['cross-pipe', 'lrtb'],
  ])('turns the library pipe %s into the flexible pipe %s', (from, shape) => {
    const result = migrateLegacyScadaSymbol(icon(from, { pipeThickness: 20, scadaColorPrimary: '#fff' }))
    expect(result.config).toMatchObject({ iconSet: 'pipe', pipeShape: shape })
    for (const key of ['symbol', 'pipeThickness', 'scadaColorPrimary']) expect(result.config).not.toHaveProperty(key)
  })

  it('turns meters into a dial gauge', () => {
    expect(migrateLegacyScadaSymbol(icon('bottom-flow-meter')).config).toMatchObject({
      iconSet: 'gauge',
      gaugeStyle: 'classic',
    })
  })

  it('keeps templates, symbols without a replacement and other widgets as they are', () => {
    for (const source of [icon('template-valve'), icon('solar-panel-hp'), widget('ICON', { icon: 'pump' })])
      expect(migrateLegacyScadaSymbol(source)).toBe(source)
  })

  it('runs when a saved widget is normalized, and converts a retired TANK to a template tank', () => {
    expect(normalizeWidget(icon('vertical-tank')).config.symbol).toBe('template-water-tank')
    expect(normalizeWidget(widget('TANK', { shape: 'rect' })).config.symbol).toBe('template-raw-water-basin')
    expect(normalizeWidget(widget('TANK')).config.symbol).toBe('template-water-tank')
    // The old label becomes the name drawn on the tank.
    expect(normalizeWidget(widget('TANK')).config.scadaTankTitle).toBe('LT201')
  })
})

describe('pipes saved as SVG code', () => {
  it('turns a retired PIPE and its earlier SVG conversion into a flexible pipe', () => {
    expect(normalizeWidget(widget('PIPE', { direction: 'vertical', color: '#111111' })).config).toMatchObject({
      iconSet: 'pipe',
      pipeShape: 'tb',
      pipeColor: '#111111',
    })
    const saved = widget('ICON', {
      iconSet: 'svg',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 12" preserveAspectRatio="none"><rect x="0" y="1" width="100" height="10" rx="2" fill="currentColor"/></svg>',
      iconStatusEnabled: true,
      iconStatusProperty: 'flowing',
      runningColor: '#22c55e',
      stoppedColor: '#64748b',
    })
    const result = normalizeWidget(saved)
    expect(result.config).toMatchObject({
      iconSet: 'pipe',
      pipeShape: 'lr',
      pipeColor: '#64748b',
      flowColor: '#22c55e',
    })
    for (const key of ['svg', 'iconStatusEnabled', 'runningColor']) expect(result.config).not.toHaveProperty(key)
    expect(result.bindings).toEqual(saved.bindings)
  })

  it('keeps other SVG code icons', () => {
    const custom = widget('ICON', { iconSet: 'svg', svg: '<svg viewBox="0 0 24 24"/>' })
    expect(migrateLegacySvgPipe(custom)).toBe(custom)
  })
})
