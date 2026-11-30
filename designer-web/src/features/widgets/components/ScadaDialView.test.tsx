import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { dialAngle, dialInsertDefaults, dialStyleOf, dialTickLabels, readDialSettings } from '../utils/scada-dial.utils'
import { ScadaDialView } from './ScadaDialView'

const draw = (config: Record<string, unknown>) =>
  render(<ScadaDialView config={{ iconSet: 'gauge', ...config }} alt="Dial" locale="en" />).container

describe('dial gauge settings', () => {
  it('maps the value on min–max and keeps it on the scale', () => {
    expect(readDialSettings({ value: 5, min: 0, max: 10 }).fraction).toBe(0.5)
    expect(readDialSettings({ value: 50, min: 0, max: 10 }).fraction).toBe(1)
    expect(readDialSettings({ value: '-3', min: 0, max: 10 }).fraction).toBe(0)
    // An invalid range does not divide by zero.
    expect(readDialSettings({ value: 1, min: 5, max: 5 }).max).toBe(6)
  })

  it('turns the needle over 270° (round) or 180° (semicircle)', () => {
    expect(dialAngle(dialStyleOf('classic'), 0)).toBe(-135)
    expect(dialAngle(dialStyleOf('classic'), 1)).toBe(135)
    expect(dialAngle(dialStyleOf('semi'), 0.5)).toBe(0)
  })

  it('labels the scale in the value unit', () => {
    expect(dialTickLabels(readDialSettings({ min: 0, max: 10 }), 'en')).toEqual(['0', '2', '4', '6', '8', '10'])
    expect(dialTickLabels(readDialSettings({ min: 0, max: 1, gaugeMajorTicks: 4 }), 'en')).toEqual([
      '0',
      '0.25',
      '0.5',
      '0.75',
      '1',
    ])
  })

  it('inserts a round or semicircle frame', () => {
    expect(dialInsertDefaults('classic').size).toEqual({ width: 160, height: 160 })
    expect(dialInsertDefaults('semi').size).toEqual({ width: 160, height: 112 })
    expect(dialInsertDefaults('dark').config).toMatchObject({ iconSet: 'gauge', gaugeStyle: 'dark', min: 0, max: 10 })
  })
})

describe('ScadaDialView', () => {
  it('writes the unit large under the hub (no value badge) and points the needle at the value', () => {
    const container = draw({ value: 7.5, min: 0, max: 10, unit: 'bar' })
    const unit = container.querySelector('[data-dial-unit]')
    expect(unit?.textContent).toBe('bar')
    expect(unit?.getAttribute('fill')).toBe('var(--hmi-text)')
    expect(Number(unit?.getAttribute('font-size'))).toBeGreaterThanOrEqual(20)
    expect(container.querySelector('[data-dial-readout]')).toBeNull()
    expect(container.querySelector('[data-dial-needle]')?.getAttribute('data-dial-needle')).toBe('67.5')
    expect(container.querySelector('[data-dial-scale]')?.textContent).toContain('10')
  })

  it('draws zones past the thresholds', () => {
    const container = draw({ gaugeStyle: 'industrial', value: 95, min: 0, max: 100, gaugeLow: 20, gaugeHigh: 90 })
    expect(container.querySelector('svg')?.getAttribute('data-dial-status')).toBe('high')
    expect(container.querySelectorAll('[data-dial-zone]')).toHaveLength(3)
  })

  it('takes a custom unit color and stays readable on the dark face', () => {
    expect(
      draw({ unit: 'bar', gaugeUnitColor: '#b91c1c' }).querySelector('[data-dial-unit]')?.getAttribute('fill'),
    ).toBe('#b91c1c')
    expect(draw({ unit: '%', gaugeStyle: 'dark' }).querySelector('[data-dial-unit]')?.getAttribute('fill')).toBe(
      '#f8fafc',
    )
  })

  it('draws the default face from the HMI theme tokens, not hex literals', () => {
    const html = draw({ unit: 'bar' }).innerHTML
    expect(html).toContain('var(--hmi-surface)')
    expect(html).toContain('var(--hmi-text-secondary)')
    expect(html).not.toMatch(/(fill|stroke|stop-color)="#(1e293b|334155|0f172a)"/)
  })

  it('writes the scale numbers large and thins out long ones', () => {
    const labels = (config: Record<string, unknown>) =>
      [...draw(config).querySelectorAll('[data-dial-scale] text')].map((node) => node.textContent)
    const sizes = [...draw({ min: 0, max: 10 }).querySelectorAll('[data-dial-scale] text')].map((node) =>
      Number(node.getAttribute('font-size')),
    )
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(18)
    expect(labels({ min: 0, max: 4000 })).toEqual(['0', '1,600', '4,000'])
  })
})
