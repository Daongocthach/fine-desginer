import { useRef, useState, type CSSProperties } from 'react'
import { Maximize2 } from 'lucide-react'
import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/common/components/ui/dialog'
import { useTranslation } from 'react-i18next'
import { parseColor } from '@/common/components/ui/color-input.utils'
import { isGradientPaint, paintToCss, useSvgPaint } from '@/common/utils/color-paint.utils'
import { resolveApiAssetUrl } from '@/services/api'
import type { WidgetComponentProps, WidgetConfig } from '../types'

const ICON_NAMES = new Set<string>(iconNames)

const OBJECT_POSITIONS = new Set(['center', 'top', 'bottom', 'left', 'right'])

/**
 * The image's own opaque background colour (hex or rgb), so the zoom popup matches the image
 * on the screen; `dark` picks the popup theme that keeps its text and close button readable.
 */
function popupBackground(background: unknown): { color: string; dark: boolean } | undefined {
  if (typeof background !== 'string' || (!/^\s*(#|rgba?\()/i.test(background) && !isGradientPaint(background)))
    return undefined
  const { hex, alpha } = parseColor(background)
  if (alpha < 100) return undefined
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return { color: background, dark: 0.299 * r + 0.587 * g + 0.114 * b < 140 }
}

/** The `config.states` entry whose value equals the current value (compared as text). */
function matchingState(config: WidgetConfig, value: unknown): Record<string, unknown> | undefined {
  if (!Array.isArray(config.states)) return undefined
  const current = String(value ?? config.value ?? '')
  return config.states.find(
    (state): state is Record<string, unknown> =>
      Boolean(state) && typeof state === 'object' && String((state as Record<string, unknown>).value) === current,
  )
}

export function ImageWidget({ widget, value, values, projectId, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const [screenTheme, setScreenTheme] = useState('light')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const config = widget.config
  const zoomIconColor = typeof config.zoomIconColor === 'string' ? config.zoomIconColor : undefined
  const zoomIconPaint = useSvgPaint(zoomIconColor, `img-zoom-${widget.id}`)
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
  const imageAlt = typeof alt === 'string' ? alt : (widget.name ?? t('designer.palette.items.IMAGE'))
  const image = <img src={src} alt={imageAlt} style={{ width: '100%', height: '100%', objectFit, objectPosition }} />
  if (config.zoomOnClick !== true) return image
  const iconSize =
    typeof config.zoomIconSize === 'number' && Number.isFinite(config.zoomIconSize)
      ? Math.min(64, Math.max(8, config.zoomIconSize))
      : 16
  const customIcon =
    typeof config.zoomIcon === 'string' && ICON_NAMES.has(config.zoomIcon) ? (config.zoomIcon as IconName) : undefined
  const content = (
    <>
      {image}
      {config.showZoomIcon !== false && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 right-2 flex items-center justify-center text-foreground"
          style={zoomIconPaint.defs ? undefined : { color: zoomIconColor }}
        >
          {zoomIconPaint.defs && (
            <svg aria-hidden="true" width={0} height={0} className="pointer-events-none absolute">
              <defs>{zoomIconPaint.defs}</defs>
            </svg>
          )}
          {customIcon ? (
            <DynamicIcon
              name={customIcon}
              color={zoomIconPaint.defs ? zoomIconPaint.paint : undefined}
              size={iconSize}
              fallback={() => <Maximize2 size={iconSize} color={zoomIconPaint.defs ? zoomIconPaint.paint : undefined} />}
            />
          ) : (
            <Maximize2 size={iconSize} color={zoomIconPaint.defs ? zoomIconPaint.paint : undefined} />
          )}
        </span>
      )}
    </>
  )
  if (!runtime || config.disabled === true) return <div className="relative h-full w-full">{content}</div>
  const backdrop = popupBackground(config.background)
  const popupTheme =
    config.zoomPopupTheme === 'dark' || config.zoomPopupTheme === 'light'
      ? config.zoomPopupTheme
      : backdrop
        ? backdrop.dark
          ? 'dark'
          : 'light'
        : screenTheme
  return (
    <Dialog
      open={expanded}
      onOpenChange={(open) => {
        if (open)
          setScreenTheme(
            triggerRef.current?.closest('[data-hmi-theme]')?.getAttribute('data-hmi-theme') === 'dark'
              ? 'dark'
              : 'light',
          )
        setExpanded(open)
      }}
    >
      <DialogTrigger
        ref={triggerRef}
        type="button"
        aria-label={t('designer.properties.expandImage')}
        title={t('designer.properties.expandImage')}
        className="relative block h-full w-full cursor-zoom-in border-0 bg-transparent p-0"
      >
        {content}
      </DialogTrigger>
      <DialogContent
        data-hmi-theme={popupTheme}
        style={
          {
            ...paintToCss(backdrop?.color ?? 'var(--hmi-surface)', 'background'),
            color: 'var(--hmi-text)',
            borderColor: 'var(--hmi-border)',
            '--muted-foreground': 'var(--hmi-text-muted)',
            '--muted': 'var(--hmi-surface-muted)',
            '--foreground': 'var(--hmi-text)',
          } as CSSProperties
        }
        aria-describedby={undefined}
        className="hmi-theme flex max-h-[95dvh] w-[calc(100%-2rem)] max-w-[95vw] flex-col p-4"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <DialogTitle className="sr-only">{imageAlt || t('designer.properties.expandImage')}</DialogTitle>
        <img src={src} alt={imageAlt} className="max-h-[85dvh] w-full object-contain" />
      </DialogContent>
    </Dialog>
  )
}
