import { useSyncExternalStore } from 'react'
import type { WidgetConfig } from '@/features/widgets/types'
import { TEXT_STYLE_KEYS } from '@/features/widgets/utils/text-style.utils'

/** Config keys that make up the look of a widget (frame and text), not its content or data. */
export const STYLE_CLIPBOARD_KEYS: readonly string[] = [
  ...TEXT_STYLE_KEYS,
  'textColor',
  'background',
  'borderColor',
  'borderWidth',
  'borderStyle',
  'strokeHidden',
  'radius',
  'opacity',
  'shadowSize',
  'fills',
  'effects',
  'radiusCorners',
  'borderSides',
  'textShadow',
  'textTransform',
  'filter',
  'blendMode',
  'clipShape',
]

let clipboard: WidgetConfig | null = null
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

/** Style keys of a config that are set (what "copy style" remembers). */
export function pickStyle(config: WidgetConfig): WidgetConfig {
  const picked: WidgetConfig = {}
  for (const key of STYLE_CLIPBOARD_KEYS) {
    if (config[key] !== undefined) picked[key] = config[key]
  }
  return picked
}

export function copyStyle(config: WidgetConfig) {
  clipboard = pickStyle(config)
  emit()
}

/** The copied style, or null when nothing was copied yet. */
export function copiedStyle(): WidgetConfig | null {
  return clipboard
}

export function useHasCopiedStyle(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => clipboard !== null,
  )
}
