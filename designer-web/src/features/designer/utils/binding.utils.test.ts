import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { BINDABLE_PROPERTIES, bindablePropertiesOf, bindTag, defaultBindingProperty } from './binding.utils'

function widget(type: string, extra: Partial<DesignerWidget> = {}): DesignerWidget {
  return { id: 'w', type, x: 0, y: 0, width: 100, height: 40, rotation: 0, zIndex: 0, config: {}, ...extra }
}

describe('bindablePropertiesOf', () => {
  it.each(['MOTOR', 'PUMP', 'VALVE', 'FAN', 'CONVEYOR', 'SENSOR', 'HEATER', 'CIRCUIT_BREAKER'])(
    'lists running and alarm for the %s device',
    (type) => {
      expect(bindablePropertiesOf(widget(type))).toEqual(['state', 'running', 'alarm', 'value', 'color', 'visible'])
    },
  )

  it('lists the properties the renderers read', () => {
    expect(bindablePropertiesOf(widget('PIPE'))).toEqual(['flowing', 'color', 'visible'])
    expect(bindablePropertiesOf(widget('ICON'))).toEqual(['color', 'visible'])
    expect(bindablePropertiesOf(widget('LINEAR_GAUGE'))).toEqual(['value', 'color', 'visible'])
    expect(bindablePropertiesOf(widget('BUTTON'))).toEqual(['text', 'disabled', 'value', 'visible'])
    expect(bindablePropertiesOf(widget('NAVIGATION_BUTTON'))).toEqual(['text', 'disabled', 'badge', 'visible'])
    for (const type of ['SLIDER', 'NUMERIC_INPUT', 'TEXT_INPUT', 'SELECT', 'RADIO_GROUP', 'CHECKBOX', 'ROCKER_BUTTON'])
      expect(bindablePropertiesOf(widget(type))).toEqual(['value', 'disabled', 'visible'])
    for (const type of ['SWITCH', 'TOGGLE_BUTTON'])
      expect(bindablePropertiesOf(widget(type))).toEqual(['value', 'state', 'disabled', 'visible'])
  })

  it('accepts lower-case types and falls back to value and visible', () => {
    expect(bindablePropertiesOf(widget('tank'))).toEqual(['value', 'color', 'visible'])
    expect(bindablePropertiesOf(widget('CUSTOM_THING'))).toEqual(['value', 'visible'])
  })

  it('returns a copy, so callers cannot change the table', () => {
    const list = bindablePropertiesOf(widget('TEXT'))
    list.push('extra')
    expect(BINDABLE_PROPERTIES.TEXT).toEqual(['text', 'color', 'visible'])
  })

  it('keeps the catalog propertySchema list first', () => {
    const custom = widget('MOTOR', {
      definition: { type: 'MOTOR', propertySchema: { bindable: ['value', 'value', 'speed'] } },
    })
    expect(bindablePropertiesOf(custom)).toEqual(['value', 'speed'])
  })
})

describe('defaultBindingProperty', () => {
  it.each([
    ['CONVEYOR', 'state'],
    ['SENSOR', 'state'],
    ['HEATER', 'state'],
    ['CIRCUIT_BREAKER', 'state'],
    ['MOTOR', 'state'],
    ['PIPE', 'flowing'],
    ['SWITCH', 'value'],
    ['TOGGLE_BUTTON', 'value'],
    ['CHECKBOX', 'value'],
    ['RADIO_GROUP', 'value'],
    ['SELECT', 'value'],
    ['TEXT_INPUT', 'value'],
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
