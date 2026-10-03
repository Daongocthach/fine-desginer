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
    name: screen?.name ?? '',
    resolutionName: preset?.label || screen?.config?.resolutionName || `${width} × ${height}`,
    width,
    height,
    description: screen?.description || '',
    background: screen?.background || DEFAULT_SCREEN_BACKGROUND,
    showInNavigation: screen?.config?.showInNavigation !== false,
  }
}

/** Keeps the screen's other config fields and its startup flag. */
export function toScreenPayload(values: ScreenFormValues, projectId: string, screen: Screen | null): ScreenPayload {
  return {
    projectId,
    name: values.name,
    description: values.description || undefined,
    background: values.background || DEFAULT_SCREEN_BACKGROUND,
    type: 'PAGE',
    width: values.width,
    height: values.height,
    isStartup: screen?.isStartup ?? false,
    config: {
      ...(screen?.config ?? {}),
      resolutionName: values.resolutionName,
      showInNavigation: values.showInNavigation,
    },
  }
}
