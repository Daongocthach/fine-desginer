import { describe, expect, it } from 'vitest'
import i18n from '@/i18n/config'
import { buildLayoutTemplate } from './layout-templates.utils'
import {
  commonNamePrefix,
  deriveSymbolSlots,
  instantiateSymbol,
  matchSlotTags,
  parseSymbolDefinition,
  suggestSlotPrefixes,
  type SymbolDefinition,
} from './symbol.utils'

const tags = [
  { id: 't1', name: 'P101_Running' },
  { id: 't2', name: 'P101_Speed' },
  { id: 't3', name: 'P101_Current' },
  { id: 't4', name: 'P101_Pressure' },
  { id: 't5', name: 'P102_Running' },
  { id: 't6', name: 'p102.speed' },
  { id: 't7', name: 'FT101' },
  { id: 't8', name: 'P102_Current' },
]

describe('template slots', () => {
  it('cuts the common prefix of tag names at a separator', () => {
    expect(commonNamePrefix(['P101_Speed', 'P101_Status'])).toBe('P101_')
    expect(commonNamePrefix(['P101_Speed'])).toBe('P101_')
    expect(commonNamePrefix(['Speed', 'Status'])).toBe('')
    expect(commonNamePrefix(['Line1.P101_Speed', 'Line1.P102_Speed'])).toBe('Line1.')
  })

  it('matches slots by prefix + suffix, ignoring case and separators', () => {
    const slots = [
      { key: 'Running', label: 'Running', suffix: 'Running' },
      { key: 'Speed', label: 'Speed', suffix: 'Speed' },
      { key: 'Power', label: 'Power', suffix: 'Power' },
    ]
    expect(matchSlotTags(slots, tags, 'P101_')).toEqual({ Running: 't1', Speed: 't2' })
    expect(matchSlotTags(slots, tags, 'P102_')).toEqual({ Running: 't5', Speed: 't6' })
    expect(matchSlotTags(slots, tags, 'P999_')).toEqual({})
  })

  it('suggests the prefixes the project has tags for, best coverage first', () => {
    const slots = ['Running', 'Speed', 'Current', 'Pressure'].map((suffix) => ({ key: suffix, label: suffix, suffix }))
    expect(suggestSlotPrefixes(slots, tags)).toEqual([
      { prefix: 'P101_', matches: 4 },
      { prefix: 'P102_', matches: 2 },
    ])
  })

  it('binds the slots of a built-in template to the chosen tag', () => {
    const definition = buildLayoutTemplate('leftSidebar', i18n.t, { width: 1680, height: 945 }, 'light')
    expect(definition.slots?.map((slot) => slot.suffix)).toEqual(['Alarm_ActiveCount'])
    const created = instantiateSymbol(definition, { x: 0, y: 0 }, 's1', 1, { slotTags: { Alarm_ActiveCount: 't9' } })
    expect(created.flatMap((widget) => widget.bindings ?? []).map((binding) => binding.tagId)).toEqual(['t9'])
    expect(created.every((widget) => !('slotBindings' in widget))).toBe(true)
  })

  it('leaves a built-in template unbound without tags', () => {
    const definition = buildLayoutTemplate('appHeader', i18n.t, { width: 1680, height: 76 }, 'light')
    const created = instantiateSymbol(definition, { x: 0, y: 0 }, 's1', 1)
    expect(created.flatMap((widget) => widget.bindings ?? [])).toEqual([])
  })

  it('turns the tags of a saved component into slots and rebinds them for another prefix', () => {
    const saved: SymbolDefinition = {
      width: 100,
      height: 40,
      widgets: [
        {
          id: 'a',
          type: 'NUMERIC_VALUE',
          x: 0,
          y: 0,
          width: 100,
          height: 20,
          rotation: 0,
          zIndex: 0,
          config: {},
          bindings: [{ property: 'value', tagId: 't2', bindingType: 'READ', transform: {} }],
          actions: [],
        },
        {
          id: 'b',
          type: 'PUMP',
          x: 0,
          y: 20,
          width: 100,
          height: 20,
          rotation: 0,
          zIndex: 1,
          config: {},
          bindings: [{ property: 'state', tagId: 't1', bindingType: 'READ', transform: {} }],
          actions: [{ event: 'click', action: 'WRITE_TAG', target: 't1', config: {} }],
        },
      ],
    }
    const { slots, slotPrefix } = deriveSymbolSlots(saved, tags)
    expect(slotPrefix).toBe('P101_')
    expect(slots).toEqual([
      { key: 't2', label: 'P101_Speed', suffix: 'Speed' },
      { key: 't1', label: 'P101_Running', suffix: 'Running' },
    ])
    const stored = parseSymbolDefinition(JSON.parse(JSON.stringify({ ...saved, slots, slotPrefix })))!
    expect(stored.slots).toEqual(slots)
    expect(stored.slotPrefix).toBe('P101_')

    const slotTags = { t2: 't6', t1: 't5' }
    const created = instantiateSymbol(stored, { x: 0, y: 0 }, 's1', 1, { slotTags })
    expect(created[0].bindings?.[0].tagId).toBe('t6')
    expect(created[1].bindings?.[0].tagId).toBe('t5')
    expect(created[1].actions?.[0].target).toBe('t5')

    // A slot mapped to '' drops what used the old tag instead of keeping P101's tag.
    const cleared = instantiateSymbol(stored, { x: 0, y: 0 }, 's1', 1, { slotTags: { t2: '', t1: 't5' } })
    expect(cleared[0].bindings).toEqual([])
  })
})
