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
})
