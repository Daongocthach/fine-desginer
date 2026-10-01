import { RESOLUTION_OPTIONS } from '@/features/screens/constants'
import { MIN_SCREEN_HEIGHT, MIN_SCREEN_WIDTH } from '../constants'
import type { DesignerScreen } from '../types'

/** Keys of the screen property panel that change the screen document. */
export type ScreenPropertyKey = 'screenName' | 'description' | 'backgroundColor' | 'resolution' | 'width' | 'height'

const SCREEN_PROPERTY_KEYS = new Set<string>([
  'screenName',
  'description',
  'backgroundColor',
  'resolution',
  'width',
  'height',
])

export function isScreenPropertyKey(key: string): key is ScreenPropertyKey {
  return SCREEN_PROPERTY_KEYS.has(key)
}

/** The screen after one property panel edit, or null when the value does not apply (unknown resolution). */
export function applyScreenProperty(
  screen: DesignerScreen,
  key: ScreenPropertyKey,
  value: string | number | boolean,
): DesignerScreen | null {
  switch (key) {
    case 'screenName':
      return { ...screen, name: String(value) }
    case 'description':
      return { ...screen, description: String(value) }
    case 'backgroundColor':
      return { ...screen, background: String(value) }
    case 'resolution': {
      const option = RESOLUTION_OPTIONS.find((item) => item.label === String(value))
      return option
        ? {
            ...screen,
            width: option.width,
            height: option.height,
            config: { ...(screen.config || {}), resolutionName: option.label },
          }
        : null
    }
    case 'width':
      return { ...screen, width: Math.max(MIN_SCREEN_WIDTH, Number(value) || MIN_SCREEN_WIDTH) }
    case 'height':
      return { ...screen, height: Math.max(MIN_SCREEN_HEIGHT, Number(value) || MIN_SCREEN_HEIGHT) }
  }
}
