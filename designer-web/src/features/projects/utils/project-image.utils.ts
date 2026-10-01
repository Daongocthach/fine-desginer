import { PROJECT_IMAGE_MAX_BYTES, PROJECT_IMAGE_TYPES } from '../constants'

/** Translation key of the problem with `file`, or null when it can be uploaded as a thumbnail. */
export function validateProjectImage(file: File): string | null {
  if (!(PROJECT_IMAGE_TYPES as readonly string[]).includes(file.type)) return 'projects.createModal.imageTypeError'
  if (file.size > PROJECT_IMAGE_MAX_BYTES) return 'projects.createModal.imageSizeError'
  return null
}
