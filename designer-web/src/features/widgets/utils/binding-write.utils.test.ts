import { describe, expect, it } from 'vitest'
import type { DesignerWidget, WidgetBinding } from '../types'
import {
  clampWriteValue,
  findWriteBinding,
  isBindingWritable,
  isWithinWriteLimits,
  isWritableControl,
  toTagWriteValue,
} from './binding-write.utils'

function widget(type: string, config: Record<string, unknown> = {}, bindings: WidgetBinding[] = []): DesignerWidget {
  return { id: 'w', type, x: 0, y: 0, width: 100, height: 40, rotation: 0, zIndex: 0, config, bindings }
}

describe('isWritableControl', () => {
  it('accepts the writable control types, buttons only when momentary', () => {
    expect(isWritableControl(widget('SWITCH'))).toBe(true)
    expect(isWritableControl(widget('numeric_input'))).toBe(true)
    expect(isWritableControl(widget('TEXT'))).toBe(false)
    expect(isWritableControl(widget('GAUGE'))).toBe(false)
    expect(isWritableControl(widget('BUTTON'))).toBe(false)
    expect(isWritableControl(widget('BUTTON', { behavior: 'click' }))).toBe(false)
    expect(isWritableControl(widget('BUTTON', { behavior: 'momentary' }))).toBe(true)
    expect(isWritableControl(widget('PUSH_BUTTON', { behavior: 'momentary' }))).toBe(true)
  })
})

describe('findWriteBinding', () => {
  it('finds a WRITE or TWO_WAY binding of value with a tag', () => {
    const write = { property: 'value', tagId: 't1', bindingType: 'TWO_WAY' as const }
    expect(findWriteBinding(widget('SWITCH', {}, [{ property: 'value', tagId: 't0' }, write]))).toBe(write)
    expect(
      findWriteBinding(widget('SWITCH', {}, [{ property: 'value', tagId: 't1', bindingType: 'WRITE' }]))?.tagId,
    ).toBe('t1')
  })

  it('ignores READ bindings, other properties and bindings without a tag', () => {
    expect(findWriteBinding(widget('SWITCH', {}, [{ property: 'value', tagId: 't', bindingType: 'READ' }]))).toBe(
      undefined,
    )
    expect(findWriteBinding(widget('SWITCH', {}, [{ property: 'disabled', tagId: 't', bindingType: 'TWO_WAY' }]))).toBe(
      undefined,
    )
    expect(findWriteBinding(widget('SWITCH', {}, [{ property: 'value', bindingType: 'WRITE' }]))).toBe(undefined)
    expect(findWriteBinding(widget('SWITCH'))).toBe(undefined)
  })
})

describe('isBindingWritable', () => {
  it('refuses rules and text formats', () => {
    expect(isBindingWritable({ transform: { scale: 2 } })).toBe(true)
    expect(isBindingWritable({ config: { rules: [] } })).toBe(true)
    expect(isBindingWritable({ config: { rules: [{ op: '==', value: 1, result: 'On' }] } })).toBe(false)
    expect(isBindingWritable({ transform: { format: '{value} °C' } })).toBe(false)
    expect(isBindingWritable({ transform: { format: '' } })).toBe(true)
  })
})

describe('toTagWriteValue', () => {
  const plain: WidgetBinding = { property: 'value', tagId: 't', bindingType: 'TWO_WAY' }

  it('inverts scale, multiplier and offset', () => {
    expect(toTagWriteValue({ ...plain, transform: { scale: 10, offset: 2 } }, 52, 3)).toBe(5)
    expect(toTagWriteValue({ ...plain, config: { multiplier: 2, scale: 5 } }, 30, 1)).toBe(3)
    expect(toTagWriteValue({ ...plain, transform: { scale: 0.1 } }, 0.3, 1)).toBe(3)
  })

  it('converts to the type of the current tag value', () => {
    expect(toTagWriteValue(plain, true, 0)).toBe(1)
    expect(toTagWriteValue(plain, false, 1)).toBe(0)
    expect(toTagWriteValue(plain, 0, true)).toBe(false)
    expect(toTagWriteValue(plain, 2, false)).toBe(true)
    expect(toTagWriteValue(plain, '0', true)).toBe(false)
    expect(toTagWriteValue(plain, '42', 0)).toBe(42)
    expect(toTagWriteValue(plain, 'abc', 0)).toBe(undefined)
    expect(toTagWriteValue(plain, 7, 'text')).toBe('7')
    expect(toTagWriteValue(plain, 'manual', 'auto')).toBe('manual')
  })

  it('applies invert to booleans', () => {
    const inverted = { ...plain, transform: { invert: true } }
    expect(toTagWriteValue(inverted, true, false)).toBe(false)
    expect(toTagWriteValue(inverted, 0, true)).toBe(true)
    expect(toTagWriteValue(inverted, true, undefined)).toBe(false)
  })

  it('keeps the UI type when the tag value is unknown', () => {
    expect(toTagWriteValue({ ...plain, transform: { scale: 10 } }, 50, undefined)).toBe(5)
    expect(toTagWriteValue(plain, true, null)).toBe(true)
    expect(toTagWriteValue(plain, 'x', undefined)).toBe('x')
    expect(toTagWriteValue(plain, { a: 1 }, undefined)).toBe(undefined)
  })

  it('returns undefined for bindings that cannot be inverted', () => {
    expect(
      toTagWriteValue({ ...plain, transform: { rules: [{ op: '>', value: 1, result: 'High' }] } }, 5, 1),
    ).toBeUndefined()
    expect(toTagWriteValue({ ...plain, transform: { format: '{value} bar' } }, 5, 1)).toBeUndefined()
    expect(toTagWriteValue({ ...plain, transform: { scale: 0 } }, 5, 1)).toBeUndefined()
    expect(toTagWriteValue(plain, Number.NaN, 1)).toBeUndefined()
  })
})

describe('clampWriteValue', () => {
  it('clamps to min/max and rounds to step', () => {
    expect(clampWriteValue({ min: 0, max: 100 }, 150)).toBe(100)
    expect(clampWriteValue({ min: 0, max: 100 }, -5)).toBe(0)
    expect(clampWriteValue({ min: 0, max: 100, step: 5 }, 42)).toBe(40)
    expect(clampWriteValue({ min: 0, max: 100, step: 5 }, 43)).toBe(45)
    expect(clampWriteValue({ min: 0, max: 1, step: 0.1 }, 0.33)).toBe(0.3)
    expect(clampWriteValue({ min: 1, step: 2 }, 4)).toBe(5)
    expect(clampWriteValue({}, 12.5)).toBe(12.5)
  })

  it('never exceeds a max that is off the step grid', () => {
    expect(clampWriteValue({ min: 0, max: 10, step: 3 }, 11)).toBe(9)
  })
})

describe('isWithinWriteLimits', () => {
  it('checks numbers and numeric strings against min/max', () => {
    expect(isWithinWriteLimits({ min: 0, max: 100 }, 50)).toBe(true)
    expect(isWithinWriteLimits({ min: 0, max: 100 }, 150)).toBe(false)
    expect(isWithinWriteLimits({ min: 0, max: 100 }, -1)).toBe(false)
    expect(isWithinWriteLimits({ min: 0, max: 100 }, '101')).toBe(false)
    expect(isWithinWriteLimits({ max: 10 }, 10)).toBe(true)
    expect(isWithinWriteLimits({}, 1e9)).toBe(true)
  })

  it('lets other values pass', () => {
    expect(isWithinWriteLimits({ min: 0, max: 1 }, true)).toBe(true)
    expect(isWithinWriteLimits({ min: 0, max: 1 }, 'abc')).toBe(true)
  })
})
