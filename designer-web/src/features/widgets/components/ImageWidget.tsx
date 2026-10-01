import { useTranslation } from 'react-i18next'
import { resolveApiAssetUrl } from '@/services/api'
import type { WidgetComponentProps } from '../types'

export function ImageWidget({ widget }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const src = typeof config.src === 'string' ? resolveApiAssetUrl(config.src) : undefined
  const objectFit = config.objectFit === 'cover' || config.objectFit === 'fill' ? config.objectFit : 'contain'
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
      style={{ width: '100%', height: '100%', objectFit }}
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
