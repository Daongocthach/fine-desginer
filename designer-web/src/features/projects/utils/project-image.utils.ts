import { resolveApiAssetUrl } from '@/services/api'
import {
  INDUSTRIAL_PRESETS,
  PROJECT_IMAGE_MAX_BYTES,
  PROJECT_ICON_PREFIX,
  PROJECT_ICONS,
  PROJECT_IMAGE_TYPES,
  PROJECT_PRESET_THUMB_PREFIX,
  type ProjectIconOption,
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
  if (!normalized || normalized.startsWith(PROJECT_ICON_PREFIX)) return undefined
  if (normalized.startsWith(PROJECT_PRESET_THUMB_PREFIX)) return normalized
  return resolveApiAssetUrl(normalized)
}

/** The icon option stored as `icon:<id>`, or undefined when `value` is an image (or unknown icon). */
export function getProjectIcon(value: string | null | undefined): ProjectIconOption | undefined {
  if (!value?.startsWith(PROJECT_ICON_PREFIX)) return undefined
  const id = value.slice(PROJECT_ICON_PREFIX.length)
  return PROJECT_ICONS.find((icon) => icon.id === id)
}

/** Strips Vietnamese diacritics and case so "Kho xưởng" matches "kho xuong". */
export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim()
}
