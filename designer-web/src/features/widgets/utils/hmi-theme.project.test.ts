import { describe, expect, it } from 'vitest'
import { projectThemeVars } from './hmi-theme.utils'

describe('projectThemeVars', () => {
  it('sets the screen variables of the given mode, the font and the radius', () => {
    const theme = { fontFamily: 'Roboto', radius: 4, light: { accent: '#ff0000' }, dark: { accent: '#00ff00' } }
    expect(projectThemeVars(theme, 'dark')).toEqual({
      '--screen-hmi-accent': '#00ff00',
      '--screen-hmi-font': 'Roboto',
      '--screen-hmi-radius': '4px',
    })
  })

  it('is empty without a theme', () => {
    expect(projectThemeVars(null, 'light')).toEqual({})
  })
})
