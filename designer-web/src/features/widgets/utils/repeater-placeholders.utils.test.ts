import { describe, expect, it } from 'vitest'
import { fillPlaceholders, fillPlaceholdersDeep, itemFieldValue } from './repeater-placeholders.utils'

const item = { name: 'Pump 1', speed: 42.5, running: true, motor: { id: 'm-1' }, tags: ['a', 'b'], note: null }

describe('itemFieldValue', () => {
  it('reads fields, nested paths, array elements and the index', () => {
    expect(itemFieldValue(item, 'name', 0)).toBe('Pump 1')
    expect(itemFieldValue(item, 'motor.id', 0)).toBe('m-1')
    expect(itemFieldValue(item, 'tags.1', 0)).toBe('b')
    expect(itemFieldValue(item, 'index', 3)).toBe(3)
    expect(itemFieldValue(item, 'missing.deep', 0)).toBeUndefined()
  })
})

describe('fillPlaceholders', () => {
  it('replaces every placeholder with the item value as text', () => {
    expect(fillPlaceholders('{{name}} – {{ speed }} rpm (#{{index}})', item, 4)).toBe('Pump 1 – 42.5 rpm (#4)')
    expect(fillPlaceholders('{{running}} {{motor}}', item, 0)).toBe('true {"id":"m-1"}')
  })

  it('empties missing and null fields, keeps text without placeholders', () => {
    expect(fillPlaceholders('[{{missing}}][{{note}}]', item, 0)).toBe('[][]')
    expect(fillPlaceholders('plain {text}', item, 0)).toBe('plain {text}')
    expect(fillPlaceholders('{{ not valid! }}', item, 0)).toBe('{{ not valid! }}')
  })
})

describe('fillPlaceholdersDeep', () => {
  it('fills nested strings and copies only what changed', () => {
    const states = [{ value: '1', src: '/a.png' }]
    const config = { text: 'Hello {{name}}', size: 12, states, style: { title: '{{motor.id}}' } }
    const filled = fillPlaceholdersDeep(config, item, 0)
    expect(filled).toEqual({ text: 'Hello Pump 1', size: 12, states, style: { title: 'm-1' } })
    expect(filled.states).toBe(states)
    expect(config.text).toBe('Hello {{name}}')
  })

  it('returns the same object when there is nothing to fill', () => {
    const config = { text: 'Static', items: [1, 2] }
    expect(fillPlaceholdersDeep(config, item, 0)).toBe(config)
  })

  it('keeps numbers and booleans of a single placeholder with keepType', () => {
    expect(fillPlaceholdersDeep({ value: '{{speed}}' }, item, 0, true)).toEqual({ value: 42.5 })
    expect(fillPlaceholdersDeep({ value: '{{running}}' }, item, 0, true)).toEqual({ value: true })
    expect(fillPlaceholdersDeep({ value: '{{name}}' }, item, 0, true)).toEqual({ value: 'Pump 1' })
    expect(fillPlaceholdersDeep({ value: 'x{{speed}}' }, item, 0, true)).toEqual({ value: 'x42.5' })
    expect(fillPlaceholdersDeep({ value: '{{speed}}' }, item, 0)).toEqual({ value: '42.5' })
  })
})
