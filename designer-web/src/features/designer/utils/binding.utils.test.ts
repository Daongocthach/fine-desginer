import { migrateRetiredEquipment } from '@/features/widgets/utils/retired-equipment.utils'
import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import {
  BINDABLE_PROPERTIES,
  bindablePropertiesOf,
  bindTag,
  defaultBindingProperty,
  withDynamicProperties,
} from './binding.utils'

function widget(type: string, extra: Partial<DesignerWidget> = {}): DesignerWidget {
  return migrateRetiredEquipment({
    id: 'w',
    type,
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    rotation: 0,
    zIndex: 0,
    config: {},
    ...extra,
  })
}

describe('bindablePropertiesOf', () => {
  it.each(['TAG_TABLE', 'DATA_TABLE'])('lets %s bind its filter text', (type) => {
    expect(bindablePropertiesOf(widget(type))).toContain('filterText')
  })

  it.each(['MOTOR', 'PUMP', 'VALVE', 'FAN', 'CONVEYOR', 'SENSOR', 'HEATER', 'CIRCUIT_BREAKER'])(
    'lists running and alarm for the %s device',
    (type) => {
      expect(bindablePropertiesOf(widget(type))).toEqual(
        withDynamicProperties(['color', 'state', 'running', 'open', 'alarm', 'value', 'flowing', 'visible']),
      )
    },
  )

  it('lists the properties the renderers read', () => {
    // A saved PIPE is read as a flexible pipe.
    expect(bindablePropertiesOf(widget('PIPE')).slice(0, 6)).toEqual([
      'flowing',
      'flowValue',
      'flowReverse',
      'flowSpeed',
      'flowColor',
      'pipeColor',
    ])
    expect(bindablePropertiesOf(widget('ICON'))).toEqual(withDynamicProperties(['color', 'badge', 'visible']))
    expect(bindablePropertiesOf(widget('PROGRESS_BAR'))).toEqual(withDynamicProperties(['value', 'color', 'visible']))
    expect(bindablePropertiesOf(widget('IMAGE'))).toEqual(withDynamicProperties(['src', 'value', 'opacity', 'visible']))
    expect(bindablePropertiesOf(widget('BUTTON'))).toEqual(
      withDynamicProperties(['text', 'disabled', 'value', 'badge', 'visible']),
    )
    expect(bindablePropertiesOf(widget('NAVIGATION_BUTTON'))).toEqual(
      withDynamicProperties(['text', 'disabled', 'badge', 'visible']),
    )
    for (const type of ['SLIDER', 'INPUT', 'SELECT', 'CHECKBOX', 'ROCKER_BUTTON'])
      expect(bindablePropertiesOf(widget(type))).toEqual(withDynamicProperties(['value', 'disabled', 'visible']))
    for (const type of ['SWITCH', 'TOGGLE_BUTTON'])
      expect(bindablePropertiesOf(widget(type))).toEqual(
        withDynamicProperties(['value', 'state', 'disabled', 'visible']),
      )
  })

  it('accepts lower-case types and falls back to value and visible', () => {
    expect(bindablePropertiesOf(widget('tank'))).toEqual(
      withDynamicProperties(['color', 'value', 'visible', 'animActive']),
    )
    expect(bindablePropertiesOf(widget('CUSTOM_THING'))).toEqual(withDynamicProperties(['value', 'visible']))
  })

  it('returns a copy, so callers cannot change the table', () => {
    const list = bindablePropertiesOf(widget('TEXT'))
    list.push('extra')
    expect(BINDABLE_PROPERTIES.TEXT).toEqual(['text', 'color', 'visible'])
  })

  it('keeps the catalog propertySchema list first', () => {
    const custom = widget('CUSTOM', {
      definition: { type: 'CUSTOM', propertySchema: { bindable: ['value', 'value', 'speed'] } },
    })
    expect(bindablePropertiesOf(custom)).toEqual(withDynamicProperties(['value', 'speed']))
  })
})

describe('defaultBindingProperty', () => {
  it.each([
    ['SWITCH', 'value'],
    ['TOGGLE_BUTTON', 'value'],
    ['CHECKBOX', 'value'],
    ['SELECT', 'value'],
    ['INPUT', 'value'],
    ['ROCKER_BUTTON', 'value'],
    ['TEXT', 'text'],
    ['BUTTON', 'disabled'],
  ])('%s binds %s first', (type, property) => {
    expect(defaultBindingProperty(type)).toBe(property)
  })

  it('every default property is bindable for its type', () => {
    // ICON keeps the generic `value` default (unchanged in Sprint 2); its bindable list is color/visible.
    for (const [type, properties] of Object.entries(BINDABLE_PROPERTIES).filter(([type]) => type !== 'ICON'))
      expect(properties, type).toContain(defaultBindingProperty(type))
  })

  it('bindTag targets the default property', () => {
    expect(bindTag(widget('PIPE'), 'tag-1')).toEqual([
      expect.objectContaining({ property: 'flowing', tagId: 'tag-1', bindingType: 'READ' }),
    ])
  })
})

describe('bindable properties of SCADA symbols', () => {
  const icon = (config: Record<string, unknown>) =>
    ({ id: 'i', type: 'ICON', name: 'i', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, config }) as never

  it('binds the zones of a multi-color symbol instead of the color', () => {
    expect(bindablePropertiesOf(icon({ iconSet: 'scada', symbol: 'template-motor-pump' }))).toEqual(
      withDynamicProperties(['visible', 'scadaColorPrimary', 'scadaColorSecondary', 'scadaColorOutline', 'animActive']),
    )
    expect(bindablePropertiesOf(icon({ iconSet: 'scada', symbol: 'template-valve' }))).toEqual(
      withDynamicProperties(['visible', 'scadaColorPrimary', 'scadaColorSecondary', 'animActive']),
    )
  })

  it('adds the liquid level and color to tank symbols', () => {
    expect(bindablePropertiesOf(icon({ iconSet: 'scada', symbol: 'template-water-tank' }))).toEqual(
      expect.arrayContaining(['scadaLevel', 'scadaLevelColor', 'scadaColorPrimary']),
    )
  })
  it('keeps the color binding of other icon sets', () => {
    expect(bindablePropertiesOf(icon({ iconSet: 'lucide', icon: 'activity' }))).toEqual(
      withDynamicProperties(['color', 'badge', 'visible']),
    )
  })
})

describe('default binding property of SCADA tanks', () => {
  const icon = (config: Record<string, unknown>) =>
    ({ id: 'i', type: 'ICON', name: 'i', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, config }) as never
  it('binds a dropped tag to the liquid level and offers it first', () => {
    const tank = icon({ iconSet: 'scada', symbol: 'template-water-tank' })
    expect(bindTag(tank, 'tag-1')[0]).toMatchObject({ property: 'scadaLevel', tagId: 'tag-1' })
    expect(bindablePropertiesOf(tank)[0]).toBe('scadaLevel')
  })
})
