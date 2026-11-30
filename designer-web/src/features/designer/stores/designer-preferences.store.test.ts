import { describe, expect, it } from 'vitest'
import { SIDEBAR_WIDTH_LIMITS, parseDesignerPreferences } from './designer-preferences.store'

describe('designer preferences', () => {
  it('defaults the screen list for preferences stored before it existed', () => {
    const preferences = parseDesignerPreferences(JSON.stringify({ leftPanelWidth: 400 }))
    expect(preferences.leftPanelWidth).toBe(400)
    expect(preferences.screensSectionOpen).toBe(true)
  })

  it('clamps a stored left panel width to its limits', () => {
    expect(parseDesignerPreferences(JSON.stringify({ leftPanelWidth: 5000 })).leftPanelWidth).toBe(
      SIDEBAR_WIDTH_LIMITS.left.max,
    )
  })
})
