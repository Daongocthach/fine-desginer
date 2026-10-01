export type ResolutionCategory = 'desktop' | 'tablet' | 'mobile'

export interface ResolutionOption {
  label: string
  width: number
  height: number
  category?: ResolutionCategory
}

/** Screen size presets; the label is stored in `config.resolutionName`. */
export const RESOLUTION_OPTIONS: ResolutionOption[] = [
  { label: '1920 × 1080 (Full HD)', width: 1920, height: 1080, category: 'desktop' },
  { label: '1366 × 768 (HD+)', width: 1366, height: 768, category: 'desktop' },
  { label: '1280 × 720 (HD)', width: 1280, height: 720, category: 'desktop' },
  { label: '2560 × 1440 (2K QHD)', width: 2560, height: 1440, category: 'desktop' },
  { label: '3840 × 2160 (4K UHD)', width: 3840, height: 2160, category: 'desktop' },
  { label: '1024 × 768 (Tablet Landscape)', width: 1024, height: 768, category: 'tablet' },
  { label: '768 × 1024 (Tablet Portrait)', width: 768, height: 1024, category: 'tablet' },
  { label: '1280 × 800 (Tablet 10")', width: 1280, height: 800, category: 'tablet' },
  { label: '390 × 844 (Mobile iPhone)', width: 390, height: 844, category: 'mobile' },
  { label: '412 × 915 (Mobile Android)', width: 412, height: 915, category: 'mobile' },
  { label: '844 × 390 (Mobile Landscape)', width: 844, height: 390, category: 'mobile' },
]

/** Screen created when a project without screens is opened. */
export const DEFAULT_SCREEN = { name: 'Main', width: 1920, height: 1080 } as const

/** Limits of CreateScreenDto on the server. */
export const SCREEN_NAME_MAX_LENGTH = 150
export const SCREEN_DESCRIPTION_MAX_LENGTH = 1000
export const SCREEN_SIZE_MIN = 1
export const SCREEN_SIZE_MAX = 16384
