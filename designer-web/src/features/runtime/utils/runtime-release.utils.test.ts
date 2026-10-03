import { describe, expect, it } from 'vitest'
import { ApiError } from '@/services/api/api-error'
import {
  createReleaseAssetRewriter,
  hasNewerRelease,
  isReleaseOutdated,
  readRuntimeBuildMeta,
} from './runtime-release.utils'

const base = '/runtime-releases/p1/r1/'

describe('runtime release utils', () => {
  it('reads the release meta tags of the entry', () => {
    const doc = new DOMParser().parseFromString(
      `<head><meta name="fine-runtime-base" content="${base}"><meta name="fine-runtime-project" content="p1"><meta name="fine-runtime-release" content="r1"></head>`,
      'text/html',
    )
    expect(readRuntimeBuildMeta(doc)).toEqual({ base, projectId: 'p1', releaseId: 'r1' })
    expect(readRuntimeBuildMeta(new DOMParser().parseFromString('<head></head>', 'text/html'))).toEqual({
      base: '',
      projectId: '',
      releaseId: '',
    })
  })

  it('maps uploads and asset references to the media of the release only', () => {
    const rewrite = createReleaseAssetRewriter(base, {
      media: ['/uploads/projects/p1/assets/a.webp'],
      assets: { 'asset:a': '/uploads/projects/p1/assets/a.webp' },
    })
    expect(rewrite('/uploads/projects/p1/assets/a.webp')).toBe(`${base}media/projects/p1/assets/a.webp`)
    expect(rewrite('asset:a')).toBe(`${base}media/projects/p1/assets/a.webp`)
    // Not part of the release: normal resolution.
    expect(rewrite('/uploads/other.webp')).toBeUndefined()
  })

  it('detects an outdated release', () => {
    expect(isReleaseOutdated(new ApiError('x', { status: 409, code: 'RELEASE_OUTDATED' }))).toBe(true)
    expect(isReleaseOutdated(new ApiError('x', { status: 409 }))).toBe(false)
    expect(hasNewerRelease('r2', 'r1')).toBe(true)
    expect(hasNewerRelease('r1', 'r1')).toBe(false)
    // Legacy projects without an activated release keep serving the latest one.
    expect(hasNewerRelease(null, 'r1')).toBe(false)
  })
})
