import { useTranslation } from 'react-i18next'
import { resolveApiAssetUrl } from '@/services/api'
import type { WidgetComponentProps, WidgetConfig } from '../types'

const OBJECT_POSITIONS = new Set(['center', 'top', 'bottom', 'left', 'right'])

/** The `config.states` entry whose value equals the current value (compared as text). */
function matchingState(config: WidgetConfig, value: unknown): Record<string, unknown> | undefined {
  if (!Array.isArray(config.states)) return undefined
  const current = String(value ?? config.value ?? '')
  return config.states.find(
    (state): state is Record<string, unknown> =>
      Boolean(state) && typeof state === 'object' && String((state as Record<string, unknown>).value) === current,
  )
}

export function ImageWidget({ widget, value, values, projectId }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  // A state matching the bound/static `value` picks the image; otherwise a `src` binding
  // (dynamic image) wins over the static source.
  const state = matchingState(config, values?.value ?? value)
  const boundSrc = typeof values?.src === 'string' && values.src ? values.src : undefined
  const stateSrc = typeof state?.src === 'string' ? state.src : undefined
  const rawSrc = stateSrc ?? boundSrc ?? (typeof config.src === 'string' ? config.src : undefined)
  const alt = typeof state?.alt === 'string' ? state.alt : config.alt
  const src = rawSrc ? resolveApiAssetUrl(rawSrc, projectId) : undefined
  const objectFit =
    config.objectFit === 'cover' || config.objectFit === 'fill' || config.objectFit === 'none'
      ? config.objectFit
      : 'contain'
  const objectPosition =
    typeof config.objectPosition === 'string' && OBJECT_POSITIONS.has(config.objectPosition)
      ? config.objectPosition
      : undefined
  if (!src)
    return (
      <div className="widget-placeholder flex h-full w-full items-center justify-center">
        {t('designer.palette.items.IMAGE')}
      </div>
    )
  return (
    <img
      src={src}
      alt={typeof alt === 'string' ? alt : (widget.name ?? t('designer.palette.items.IMAGE'))}
      style={{ width: '100%', height: '100%', objectFit, objectPosition }}
    />
  )
}
