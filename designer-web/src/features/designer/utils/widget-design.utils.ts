import type { WidgetConfig } from '@/features/widgets/types'
import { PIPE_KEYS } from '@/features/widgets/constants/flex-pipe.constants'

/** Look settings a pipe keeps when it changes to another kind of fitting. */
export function pipeLook(config: WidgetConfig, wasPipe: boolean): WidgetConfig {
  if (!wasPipe) return {}
  const keys = [
    PIPE_KEYS.diameter,
    PIPE_KEYS.flanges,
    PIPE_KEYS.flowing,
    PIPE_KEYS.reverse,
    PIPE_KEYS.speed,
    PIPE_KEYS.size,
    PIPE_KEYS.spacing,
    PIPE_KEYS.fluidFill,
  ]
  return Object.fromEntries(keys.filter((key) => config[key] !== undefined).map((key) => [key, config[key]]))
}
