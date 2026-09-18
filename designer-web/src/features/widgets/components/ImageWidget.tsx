import { resolveApiAssetUrl } from '@/api/http-client'
import type { WidgetComponentProps } from '../registry/widget-registry'

export default function ImageWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const src = typeof config.src === 'string' ? resolveApiAssetUrl(config.src) : undefined
  const objectFit = config.objectFit === 'cover' || config.objectFit === 'fill' ? config.objectFit : 'contain'
  if (!src) return <div className="widget-placeholder flex h-full w-full items-center justify-center">Hình ảnh</div>
  return (
    <img
      src={src}
      alt={typeof config.alt === 'string' ? config.alt : (widget.name ?? 'Hình ảnh')}
      style={{ width: '100%', height: '100%', objectFit }}
    />
  )
}
