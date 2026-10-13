import { describe, expect, it } from 'vitest'
import { INDUSTRIAL_PRESETS } from '../constants'
import { normalizeProjectThumbnail, resolveProjectThumbnailUrl } from './project-image.utils'

describe('normalizeProjectThumbnail', () => {
  it('replaces the remote preset image of older projects with the bundled one', () => {
    const preset = INDUSTRIAL_PRESETS[1]
    expect(normalizeProjectThumbnail(preset.legacyThumb)).toBe(preset.thumb)
  })

  it('keeps uploaded and bundled thumbnails, and maps nothing to an empty string', () => {
    expect(normalizeProjectThumbnail('/uploads/projects/a.png')).toBe('/uploads/projects/a.png')
    expect(normalizeProjectThumbnail(INDUSTRIAL_PRESETS[0].thumb)).toBe(INDUSTRIAL_PRESETS[0].thumb)
    expect(normalizeProjectThumbnail(null)).toBe('')
  })
})

describe('resolveProjectThumbnailUrl', () => {
  it('serves presets from the web app without going through the API origin', () => {
    expect(resolveProjectThumbnailUrl(INDUSTRIAL_PRESETS[0].legacyThumb)).toBe(INDUSTRIAL_PRESETS[0].thumb)
  })

  it('never points a preset at the Internet', () => {
    for (const preset of INDUSTRIAL_PRESETS) {
      expect(resolveProjectThumbnailUrl(preset.thumb)).not.toMatch(/^https?:/)
    }
  })

  it('returns undefined without a thumbnail', () => {
    expect(resolveProjectThumbnailUrl('')).toBeUndefined()
  })
})
