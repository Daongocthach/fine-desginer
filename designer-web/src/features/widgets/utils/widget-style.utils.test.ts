import { describe, expect, it } from 'vitest'
import type { ProjectWidgetStyle } from '../types'
import {
  applyWidgetStyles,
  captureStyleConfig,
  detachStylePatch,
  linkStylePatch,
  resetOverridesPatch,
  styleOverrides,
  styleWithOverrides,
} from './widget-style.utils'

const primary: ProjectWidgetStyle = {
  id: 's1',
  name: 'Primary',
  type: 'BUTTON',
  config: { background: '#2563eb', textColor: '#ffffff', radius: 12 },
}

describe('widget styles', () => {
  it('draws the style under the widget’s own config', () => {
    const widget = { type: 'button', config: { styleId: 's1', text: 'Go', background: '#ff0000', radius: undefined } }
    expect(applyWidgetStyles(widget, [primary]).config).toEqual({
      background: '#ff0000',
      textColor: '#ffffff',
      radius: 12,
      styleId: 's1',
      text: 'Go',
    })
  })

  it('ignores a missing style or one made for another type', () => {
    const widget = { type: 'TEXT', config: { styleId: 's1' } }
    expect(applyWidgetStyles(widget, [primary])).toBe(widget)
    const orphan = { type: 'BUTTON', config: { styleId: 'gone' } }
    expect(applyWidgetStyles(orphan, [primary])).toBe(orphan)
  })

  it('captures look keys only, never content or behaviour', () => {
    expect(
      captureStyleConfig({
        text: 'Go',
        bindings: [],
        actions: [],
        styleId: 'x',
        background: '#000',
        fontSize: 14,
        borderColor: '#111',
        activeBackground: '#222',
      }),
    ).toEqual({ background: '#000', fontSize: 14, borderColor: '#111', activeBackground: '#222' })
  })

  it('linking clears the widget’s own look; detaching keeps what it shows', () => {
    const config = { text: 'Go', background: '#000', fontSize: 14 }
    expect(linkStylePatch(config, primary)).toEqual({ background: undefined, fontSize: undefined, styleId: 's1' })
    expect(detachStylePatch({ styleId: 's1', textColor: '#000' }, primary)).toEqual({
      background: '#2563eb',
      textColor: '#000',
      radius: 12,
      styleId: undefined,
    })
  })

  it('lists, resets and folds overrides back into the style', () => {
    const config = { styleId: 's1', background: '#2563eb', textColor: '#000000', text: 'Go' }
    expect(styleOverrides(config, primary)).toEqual(['textColor'])
    expect(resetOverridesPatch(config, primary)).toEqual({ textColor: undefined })
    expect(styleWithOverrides(primary, config).config).toEqual({ ...primary.config, textColor: '#000000' })
  })
})
