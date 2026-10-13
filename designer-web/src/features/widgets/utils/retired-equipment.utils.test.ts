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
  config: { label: 'LT201', custom: { keep: true }, ...config },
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

describe('retired equipment conversion', () => {
  it.each(RETIRED_EQUIPMENT_TYPES)('converts %s to ICON without losing data', (type) => {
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
