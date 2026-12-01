import { describe, expect, it } from 'vitest'
import { hmiThemeVars } from './hmi-theme.utils'

describe('hmiThemeVars', () => {
  it('maps theme tokens to the --hmi-* variables', () => {
    expect(hmiThemeVars({ text: '#f8fafc', surface: '#0f172a', bogus: '#fff', border: 3 })).toEqual({
      '--hmi-text': '#f8fafc',
      '--hmi-surface': '#0f172a',
    })
  })

  it('ignores a missing or malformed theme', () => {
    expect(hmiThemeVars(undefined)).toEqual({})
    expect(hmiThemeVars('dark')).toEqual({})
    expect(hmiThemeVars(['#fff'])).toEqual({})
  })

  it('sets solid fallback and companion -paint variables for gradient theme tokens', () => {
    const grad = 'linear-gradient(135deg, #2563eb 0%, #0ea5e9 100%)'
    expect(hmiThemeVars({ surface: grad, accent: grad, border: grad })).toEqual({
      '--hmi-surface': '#2563eb',
      '--hmi-surface-paint': grad,
      '--hmi-accent': '#2563eb',
      '--hmi-accent-paint': grad,
      '--hmi-border': '#2563eb',
    })
  })
})
