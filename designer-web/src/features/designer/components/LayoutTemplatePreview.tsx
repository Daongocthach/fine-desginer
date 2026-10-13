import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RuntimeWidgetCanvas } from '@/features/widgets/components/RuntimeWidgetCanvas'
import { WidgetSampleModeContext } from '@/features/widgets/hooks/useWidgetSampleMode'
import { normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import { cn } from '@/utils/cn'
import type { LayoutTemplateKey, LayoutTemplateTheme } from '../constants/layout-templates.constants'
import { buildLayoutTemplate } from '../utils/layout-templates.utils'

interface LayoutTemplatePreviewProps {
  templateKey: LayoutTemplateKey
  theme?: LayoutTemplateTheme
  /** Size the template is built at (the screen size for full-screen templates). */
  size: { width: number; height: number }
  /** Upper bound of the rendered height in px; the preview keeps its aspect ratio. */
  maxHeight?: number
  className?: string
}

const NO_POPUPS: string[] = []
const noop = () => undefined

/**
 * Static, scaled-down render of a layout template with the real widget
 * renderers, so the preview looks like the inserted result.
 */
export function LayoutTemplatePreview({
  templateKey,
  theme = 'dark',
  size,
  maxHeight,
  className,
}: LayoutTemplatePreviewProps) {
  const { t } = useTranslation()
  const frameRef = useRef<HTMLDivElement>(null)
  const [frameWidth, setFrameWidth] = useState(0)

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    setFrameWidth(frame.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setFrameWidth(entry.contentRect.width))
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  const { width, height: templateHeight } = size
  // `t` changes with the language, so the texts follow it.
  const widgets = useMemo(
    () =>
      buildLayoutTemplate(templateKey, t, { width, height: templateHeight }, theme).widgets.map((widget) =>
        normalizeWidget({ ...widget, screenId: 'preview' }),
      ),
    [templateKey, width, templateHeight, theme, t],
  )

  const scale = frameWidth > 0 ? Math.min(frameWidth / width, maxHeight ? maxHeight / templateHeight : Infinity) : 0
  const height = Math.round(templateHeight * scale)

  return (
    <div ref={frameRef} className={cn('w-full', className)}>
      <div
        aria-hidden="true"
        className="pointer-events-none relative mx-auto overflow-hidden rounded-md border border-black/5 bg-slate-100 shadow-sm select-none dark:border-white/10 dark:bg-slate-900"
        style={{ width: Math.round(width * scale), height: Math.max(height, 1) }}
      >
        {scale > 0 && (
          <div
            className="absolute left-0 top-0 origin-top-left"
            style={{ width, height: templateHeight, transform: `scale(${scale})` }}
          >
            {/* The gallery shows the template's sample values (marked as samples), like the designer canvas. */}
            <WidgetSampleModeContext.Provider value>
              <RuntimeWidgetCanvas
                widgets={widgets}
                width={width}
                height={templateHeight}
                popupStack={NO_POPUPS}
                onClosePopup={noop}
              />
            </WidgetSampleModeContext.Provider>
          </div>
        )}
      </div>
    </div>
  )
}
