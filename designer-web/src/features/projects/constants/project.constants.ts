export interface ProjectImagePreset {
  id: string
  name: string
  thumb: string
  color: string
}

/** Stock equipment images offered as project thumbnails. */
export const INDUSTRIAL_PRESETS: readonly ProjectImagePreset[] = [
  {
    id: 'furnace',
    name: 'Industrial Furnace',
    thumb: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=160&auto=format&fit=crop&q=80',
    color: '#ea580c',
  },
  {
    id: 'cooling',
    name: 'Cooling Towers',
    thumb: 'https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?w=160&auto=format&fit=crop&q=80',
    color: '#0d9488',
  },
  {
    id: 'packaging',
    name: 'Automated Packaging Line',
    thumb: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=160&auto=format&fit=crop&q=80',
    color: '#7c3aed',
  },
  {
    id: 'power',
    name: 'Power Distribution Station',
    thumb: 'https://images.unsplash.com/photo-1473341304170-971dccb5ac1e?w=160&auto=format&fit=crop&q=80',
    color: '#d97706',
  },
  {
    id: 'compressor',
    name: 'Air Compressor Station',
    thumb: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=160&auto=format&fit=crop&q=80',
    color: '#2563eb',
  },
]

/** Thumbnails uploaded by users; enforced again by the server. */
export const PROJECT_IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const PROJECT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

// Limits of CreateProjectDto on the server.
export const PROJECT_NAME_MAX_LENGTH = 150
export const PROJECT_CODE_MAX_LENGTH = 50
export const PROJECT_DESCRIPTION_MAX_LENGTH = 1000
export const PROJECT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/

export const PROJECT_PERMISSIONS = ['VIEW', 'EDIT', 'ADMIN'] as const

/** How often an open project (status, publication) is refetched while the tab is visible. */
export const PROJECT_REFRESH_MS = 5_000

/** Default screen size of a project; the server accepts up to 16384 px per side. */
export const PROJECT_SCREEN_SIZE_LIMITS = { minWidth: 320, minHeight: 240, max: 16384 } as const
export const DEFAULT_PROJECT_SCREEN_SIZE = { width: 1920, height: 1080 } as const

/** Screen size presets offered in the project settings. */
export const PROJECT_RESOLUTION_PRESETS = [
  { width: 1920, height: 1080, noteKey: 'fullHd' },
  { width: 1366, height: 768, noteKey: 'laptopHd' },
  { width: 2560, height: 1440, noteKey: 'qhd' },
  { width: 3840, height: 2160, noteKey: 'uhd' },
] as const
