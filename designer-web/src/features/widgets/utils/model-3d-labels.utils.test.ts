import { describe, expect, it } from 'vitest'
import {
  labelBindingProperty,
  labelBoundValues,
  labelText,
  nextLabelId,
  parseLabelBindingProperty,
  readLabels,
  withLabel,
} from './model-3d-labels.utils'

describe('model 3D labels', () => {
  it('keeps valid, unique labels and normalises their settings', () => {
    expect(
      readLabels([
        { id: 'l1', part: '0/2', text: ' Motor ', decimals: 1, fontSize: 200, offset: [0, 0, 0], unit: '°C' },
        { id: 'l1', part: '0' },
        { id: 'Bad id', part: '0' },
        { id: 'l2', part: 'x' },
        null,
      ]),
    ).toEqual([{ id: 'l1', part: '0/2', text: ' Motor ', decimals: 1, fontSize: 48, unit: '°C' }])
    expect(readLabels('nope')).toEqual([])
  })

  it('pins labels on scene objects too', () => {
    expect(
      readLabels([
        { id: 'ly1', part: 'obj:ly1' },
        { id: 'l2', part: 'obj:Bad' },
      ]),
    ).toEqual([{ id: 'ly1', part: 'obj:ly1' }])
  })

  it('adds, changes and removes labels with free ids', () => {
    let labels = withLabel([], nextLabelId([]), { part: '0' })
    labels = withLabel(labels, nextLabelId(labels), { part: '1', text: 'Fan' })
    expect(labels.map((label) => label.id)).toEqual(['l1', 'l2'])
    labels = withLabel(labels, 'l1', { unit: 'bar', decimals: 2 })
    expect(labels[0]).toEqual({ id: 'l1', part: '0', unit: 'bar', decimals: 2 })
    labels = withLabel(labels, 'l1', null)
    expect(nextLabelId(labels)).toBe('l1')
  })

  it('reads label bindings', () => {
    expect(labelBindingProperty('l3', 'value')).toBe('label_l3_value')
    expect(parseLabelBindingProperty('label_l3_color')).toEqual({ id: 'l3', property: 'color' })
    expect(parseLabelBindingProperty('part_0_color')).toBeUndefined()
    expect(
      labelBoundValues({
        label_l1_value: 21.456,
        label_l1_color: ' #f00 ',
        label_l1_accent: '#22c55e',
        label_l2_value: null,
        other: 1,
      }),
    ).toEqual({
      l1: { value: 21.456, color: '#f00', accent: '#22c55e' },
    })
    expect(parseLabelBindingProperty('label_l3_accent')).toEqual({ id: 'l3', property: 'accent' })
  })

  it('shows the caption, the rounded value and the unit, or the part name', () => {
    const label = { id: 'l1', part: '0', text: 'Temp', unit: '°C', decimals: 1 }
    expect(labelText(label, 21.456, 'Motor')).toBe('Temp 21.5 °C')
    expect(labelText({ id: 'l1', part: '0' }, undefined, 'Motor')).toBe('Motor')
    expect(labelText({ id: 'l1', part: '0' }, 'RUN', 'Motor')).toBe('RUN')
    expect(labelText({ id: 'l1', part: '0', decimals: 0 }, '7.6', 'Motor')).toBe('8')
  })
})
