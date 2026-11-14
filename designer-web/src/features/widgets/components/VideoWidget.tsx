import { Clapperboard } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { resolveApiAssetUrl } from '@/services/api'
import type { WidgetComponentProps } from '../types'
import { videoSettings } from '../utils/video.utils'

/**
 * VIDEO: a native `<video>`. Preview and runtime play it with the configured
 * options; the design canvas shows its first frame (or poster), never plays
 * it, and lets pointer events through to the canvas.
 */
export function VideoWidget({ widget, values, projectId, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const settings = videoSettings(widget.config, values?.src)
  const src = settings.src ? resolveApiAssetUrl(settings.src, projectId) : undefined
  const poster = settings.poster ? resolveApiAssetUrl(settings.poster, projectId) : undefined
  const label = widget.name || t('designer.palette.items.VIDEO')

  if (!src)
    return (
      <div className="widget-placeholder flex h-full w-full flex-col items-center justify-center gap-1 text-xs">
        <Clapperboard className="size-5" aria-hidden />
        <span>{t('designer.palette.items.VIDEO')}</span>
      </div>
    )

  const style = { width: '100%', height: '100%', objectFit: settings.objectFit, display: 'block' } as const
  if (!runtime)
    return (
      <video
        key={src}
        src={src}
        poster={poster}
        muted
        playsInline
        preload="metadata"
        aria-label={label}
        className="pointer-events-none bg-hmi-surface-muted"
        style={style}
        data-video-design="true"
      />
    )
  return (
    <video
      // A new source restarts the player with the configured options.
      key={src}
      src={src}
      poster={poster}
      autoPlay={settings.autoplay}
      loop={settings.loop}
      muted={settings.muted}
      // React sets `muted` only as a property after mount; set it (and the attribute) before playback
      // starts, or browsers refuse to autoplay.
      ref={(element) => {
        if (!element) return
        element.defaultMuted = settings.muted
        element.muted = settings.muted
      }}
      controls={settings.controls}
      playsInline
      preload="auto"
      aria-label={label}
      className="bg-hmi-surface-muted"
      style={style}
    />
  )
}
