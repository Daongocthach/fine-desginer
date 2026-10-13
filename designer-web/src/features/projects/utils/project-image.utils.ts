import { resolveApiAssetUrl } from '@/services/api'
import {
  INDUSTRIAL_PRESETS,
  PROJECT_IMAGE_MAX_BYTES,
  PROJECT_IMAGE_TYPES,
  PROJECT_PRESET_THUMB_PREFIX,
} from '../constants'

/** Translation key of the problem with `file`, or null when it can be uploaded as a thumbnail. */
export function validateProjectImage(file: File): string | null {
  if (!(PROJECT_IMAGE_TYPES as readonly string[]).includes(file.type)) return 'projects.createModal.imageTypeError'
  if (file.size > PROJECT_IMAGE_MAX_BYTES) return 'projects.createModal.imageSizeError'
  return null
}

/**
 * Stored thumbnail value with the remote preset images of older projects replaced
 * by the bundled ones, so no image is loaded from the Internet.
 */
export function normalizeProjectThumbnail(url: string | null | undefined): string {
  if (!url) return ''
  return INDUSTRIAL_PRESETS.find((preset) => preset.legacyThumb === url)?.thumb ?? url
}

/**
 * Displayable URL of a stored thumbnail: bundled presets are served by the web app
 * itself, uploaded images (`/uploads/...`) by the API.
 */
export function resolveProjectThumbnailUrl(url: string | null | undefined): string | undefined {
  const normalized = normalizeProjectThumbnail(url)
  if (!normalized) return undefined
  if (normalized.startsWith(PROJECT_PRESET_THUMB_PREFIX)) return normalized
  return resolveApiAssetUrl(normalized)
}
