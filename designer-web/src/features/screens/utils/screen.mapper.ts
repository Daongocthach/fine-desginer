import { RESOLUTION_OPTIONS } from '../constants'
import type { ScreenFormValues } from '../schemas'
import type { Screen, ScreenPayload } from '../types'

export const DEFAULT_SCREEN_BACKGROUND = '#ffffff'

/** Form values of `screen`, or of a new screen with the project's size. */
export function toScreenFormValues(
  screen: Screen | null,
  defaultSize: { width: number; height: number },
): ScreenFormValues {
  const width = defaultSize.width || screen?.width || 1920
  const height = defaultSize.height || screen?.height || 1080
  const preset = RESOLUTION_OPTIONS.find((option) => option.width === width && option.height === height)
  return {
    theme: screen?.config?.theme,
    name: screen?.name ?? '',
    resolutionName: preset?.label || screen?.config?.resolutionName || `${width} × ${height}`,
    width,
    height,
    description: screen?.description || '',
    background: screen?.background || DEFAULT_SCREEN_BACKGROUND,
    isStartup: screen?.isStartup ?? false,
    isPopup: screen?.type === 'POPUP',
  }
}

/**
 * Keeps the screen's other config fields. The root screen cannot be unset here:
 * a project always keeps one, and choosing another root moves the flag.
 */
export function toScreenPayload(values: ScreenFormValues, projectId: string, screen: Screen | null): ScreenPayload {
  // Every screen is a navigation target, so the legacy flag is dropped.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { showInNavigation: _legacy, ...config } = screen?.config ?? {}
  return {
    projectId,
    name: values.name,
    description: values.description || undefined,
    background: values.background || DEFAULT_SCREEN_BACKGROUND,
    type: values.isPopup ? 'POPUP' : 'PAGE',
    width: values.width,
    height: values.height,
    isStartup: Boolean(screen?.isStartup) || values.isStartup,
    config: {
      ...config,
      // No theme of its own: the screen follows the project settings.
      theme: values.theme,
      resolutionName: values.resolutionName,
    },
  }
}
