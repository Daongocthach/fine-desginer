import { describe, expect, it } from 'vitest'
import { SIDEBAR_WIDTH_LIMITS, isWideSidebarTab, parseDesignerPreferences } from './designer-preferences.store'

describe('designer preferences', () => {
  it('gives the table and form tabs the wide panel, the widget and screen lists the narrow one', () => {
    expect(isWideSidebarTab('tags')).toBe(true)
    expect(isWideSidebarTab('database')).toBe(true)
    expect(isWideSidebarTab('settings')).toBe(true)
    expect(isWideSidebarTab('widgets')).toBe(false)
    expect(isWideSidebarTab('screens')).toBe(false)
  })

  it('defaults the wide panel width and the screen list for preferences stored before they existed', () => {
    const preferences = parseDesignerPreferences(JSON.stringify({ leftPanelWidth: 400 }))
    expect(preferences.leftPanelWidth).toBe(400)
    expect(preferences.leftWidePanelWidth).toBe(SIDEBAR_WIDTH_LIMITS.leftWide.default)
    expect(preferences.screensSectionOpen).toBe(true)
  })

  it('clamps a stored wide panel width to its limits', () => {
    expect(parseDesignerPreferences(JSON.stringify({ leftWidePanelWidth: 5000 })).leftWidePanelWidth).toBe(
      SIDEBAR_WIDTH_LIMITS.leftWide.max,
    )
  })
})
