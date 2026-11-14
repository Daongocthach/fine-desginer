import type { WidgetConfig } from '../types'

/*
 * VIDEO widget: plays an uploaded project video (`/uploads/...`, MP4/WebM) or
 * an http(s) URL. A bound `src` wins over the static one. Muted by default so
 * autoplay works (browsers block autoplay with sound).
 */

export const VIDEO_FITS = ['contain', 'cover', 'fill'] as const
export type VideoFit = (typeof VIDEO_FITS)[number]

/** Containers the server accepts for uploads (it checks the file's first bytes). */
export const VIDEO_UPLOAD_ACCEPT = 'video/mp4,video/webm'
export const MAX_VIDEO_UPLOAD_SIZE = 50 * 1024 * 1024

export interface VideoSettings {
  src: string
  poster: string
  autoplay: boolean
  loop: boolean
  muted: boolean
  controls: boolean
  objectFit: VideoFit
}

/**
 * Sources a video may load: same-origin paths (uploads of this app) and
 * http(s) URLs. Anything else (`javascript:`, `data:`, `file:`...) is dropped.
 */
export function safeVideoSource(value: unknown): string {
  if (typeof value !== 'string') return ''
  const source = value.trim()
  if (!source) return ''
  if (/^https?:\/\//i.test(source)) return source
  if (source.startsWith('/') && !source.startsWith('//')) return source
  return ''
}

/** Settings of a VIDEO config; `boundSrc` is the value of a `src` binding. */
export function videoSettings(config: WidgetConfig, boundSrc?: unknown): VideoSettings {
  const bound = safeVideoSource(boundSrc)
  return {
    src: bound || safeVideoSource(config.src),
    poster: safeVideoSource(config.poster),
    autoplay: config.autoplay !== false,
    loop: config.loop !== false,
    muted: config.muted !== false,
    controls: config.controls === true,
    objectFit: (VIDEO_FITS as readonly unknown[]).includes(config.objectFit)
      ? (config.objectFit as VideoFit)
      : 'contain',
  }
}
