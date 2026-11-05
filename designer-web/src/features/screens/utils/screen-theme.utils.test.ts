import { describe, expect, it } from 'vitest'
import { screenBackground, screenThemeOf } from './screen-theme.utils'
import { toScreenFormValues, toScreenPayload } from './screen.mapper'
import type { Screen } from '../types'

describe('screen theme', () => {
  it('keeps legacy screens light and accepts only the supported dark mode', () => {
    expect(screenThemeOf()).toBe('light')
    expect(screenThemeOf({ theme: 'invalid' })).toBe('light')
    expect(screenThemeOf({ theme: 'dark' })).toBe('dark')
    expect(screenBackground({})).toBe('#ffffff')
  })

  it('adapts default white for dark screens while preserving custom colors', () => {
    for (const background of [undefined, null, '', '#fff', '#FFFFFF']) {
      expect(screenBackground({ background, config: { theme: 'dark' } })).toBe('#0f172a')
    }
    expect(screenBackground({ background: '#123456', config: { theme: 'dark' } })).toBe('#123456')
    expect(screenBackground({ background: '#fff', config: { theme: 'light' } })).toBe('#fff')
  })

  it('follows the project theme and background when the screen has none of its own', () => {
    const project = { screenTheme: 'dark', screenBackground: '#1e293b' }
    expect(screenThemeOf({}, project)).toBe('dark')
    expect(screenThemeOf({ theme: 'light' }, project)).toBe('light')
    // Default white is no colour of its own: the project background wins, a custom colour does not.
    for (const background of [undefined, null, '', '#ffffff'])
      expect(screenBackground({ background, config: { theme: 'light' } }, project)).toBe('#1e293b')
    expect(screenBackground({ background: '#123456', config: {} }, project)).toBe('#123456')
    // No project background: the effective theme's default.
    expect(screenBackground({ background: '#ffffff', config: {} }, { screenTheme: 'dark' })).toBe('#0f172a')
    expect(screenBackground({ background: '#ffffff', config: { theme: 'light' } }, { screenTheme: 'dark' })).toBe(
      '#ffffff',
    )
  })

  it('round trips screen theme without dropping other screen configuration', () => {
    const screen = {
      config: { theme: 'dark', masterScreenId: 'header', scaleMode: 'stretch' },
    } as Screen
    const values = toScreenFormValues(screen, { width: 1920, height: 1080 })
    expect(values.theme).toBe('dark')
    expect(toScreenPayload({ ...values, theme: 'light' }, 'project', screen).config).toMatchObject({
      theme: 'light',
      masterScreenId: 'header',
      scaleMode: 'stretch',
    })
  })

  it('leaves the theme unset so a screen follows the project', () => {
    const screen = { config: { theme: 'dark', scaleMode: 'stretch' } } as Screen
    const values = toScreenFormValues({ config: {} } as Screen, { width: 1920, height: 1080 })
    expect(values.theme).toBeUndefined()
    const payload = toScreenPayload({ ...values, theme: undefined }, 'project', screen)
    expect(JSON.parse(JSON.stringify(payload.config))).toEqual({
      scaleMode: 'stretch',
      resolutionName: values.resolutionName,
    })
  })
})
