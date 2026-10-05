import { useTranslation } from 'react-i18next'
import { resolveApiAssetUrl } from '@/services/api'
import type { WidgetComponentProps } from '../types'

const OBJECT_POSITIONS = new Set(['center', 'top', 'bottom', 'left', 'right'])

export function ImageWidget({ widget, values }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  // A `src` binding (dynamic image) wins over the static source.
  const boundSrc = typeof values?.src === 'string' && values.src ? values.src : undefined
  const rawSrc = boundSrc ?? (typeof config.src === 'string' ? config.src : undefined)
  const src = rawSrc ? resolveApiAssetUrl(rawSrc) : undefined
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
      alt={typeof config.alt === 'string' ? config.alt : (widget.name ?? t('designer.palette.items.IMAGE'))}
      style={{ width: '100%', height: '100%', objectFit, objectPosition }}
    />
  )
}

export function ImageChangerWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const states = Array.isArray(config.states) ? config.states : []
  const current = String(value ?? config.value ?? '')
  const match = states.find(
    (state) => state && typeof state === 'object' && String((state as Record<string, unknown>).value) === current,
  ) as Record<string, unknown> | undefined
  const resolvedWidget = {
    ...widget,
    config: { ...config, src: match?.src ?? config.src, alt: match?.alt ?? config.alt },
  }
  return <ImageWidget widget={resolvedWidget} value={value} />
}
