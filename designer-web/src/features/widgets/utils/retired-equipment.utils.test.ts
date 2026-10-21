import { describe, expect, it } from 'vitest'
import { migrateRetiredEquipment, RETIRED_EQUIPMENT_TYPES } from './retired-equipment.utils'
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
