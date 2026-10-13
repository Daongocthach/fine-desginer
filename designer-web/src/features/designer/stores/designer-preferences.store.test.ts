import { describe, expect, it } from 'vitest'
import { parseDesignerPreferences } from './designer-preferences.store'

describe('parseDesignerPreferences screensView', () => {
  it('defaults to the thumbnail grid', () => {
    expect(parseDesignerPreferences(null).screensView).toBe('grid')
    expect(parseDesignerPreferences('{}').screensView).toBe('grid')
  })

  it('keeps the list view and ignores unknown values', () => {
    expect(parseDesignerPreferences(JSON.stringify({ screensView: 'list' })).screensView).toBe('list')
    expect(parseDesignerPreferences(JSON.stringify({ screensView: 'cards' })).screensView).toBe('grid')
  })
})
