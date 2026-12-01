import { paintToCss } from '@/common/utils/color-paint.utils'
import { screenBackground, screenThemeOf, type ScreenTheme } from '@/features/screens/utils/screen-theme.utils'
import { useProject } from '@/features/projects/hooks'
import { memo, useDeferredValue, useEffect, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { ImageOff } from 'lucide-react'
import { Skeleton } from '@/common/components/ui/skeleton'
import type { Screen } from '@/features/screens/types'
import { RuntimeWidgetCanvas } from '@/features/widgets/components/RuntimeWidgetCanvas'
import { useScreenWidgets } from '@/features/widgets/hooks/useScreenWidgets'
import { useProjectThemeVars } from '@/features/widgets/hooks/useProjectDesign'
import { WidgetSampleModeContext } from '@/features/widgets/hooks/useWidgetSampleMode'
import type { DesignerWidget } from '@/features/widgets/types'
import { cn } from '@/utils/cn'
import { useDesignerStore } from '../../stores/designer.store'
import { selectScreen, selectWidgets } from '../../stores/designer.selectors'

const noop = () => undefined

interface ThumbnailFrameProps {
  width: number
  height: number
  background?: string | null
  theme?: ScreenTheme
  widgets?: DesignerWidget[]
  loading?: boolean
  error?: boolean
  frameRef?: Ref<HTMLDivElement>
  className?: string
}

/** Scaled-down, non-interactive render of a screen with the real widget renderers. */
const ThumbnailFrame = memo(function ThumbnailFrame({
  width,
  height,
  background,
  theme,
  widgets,
  loading,
  error,
  frameRef,
  className,
}: ThumbnailFrameProps) {
  const { t } = useTranslation()
  const boxRef = useRef<HTMLDivElement>(null)
  const [boxWidth, setBoxWidth] = useState(0)
  const themeVars = useProjectThemeVars(theme ?? 'light')

  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box) return
    setBoxWidth(box.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const safeWidth = Math.max(width, 1)
  const safeHeight = Math.max(height, 1)
  const scale = boxWidth > 0 ? boxWidth / safeWidth : 0

  return (
    <div ref={frameRef} className={cn('w-full', className)}>
      <div
        ref={boxRef}
        data-hmi-theme={theme}
        aria-hidden="true"
        className="pointer-events-none relative w-full select-none overflow-hidden rounded-md border border-border"
        style={{
          ...themeVars,
          aspectRatio: `${safeWidth} / ${safeHeight}`,
          ...paintToCss(background || '#ffffff', 'background'),
        }}
      >
        {scale > 0 && widgets && widgets.length > 0 && (
          <div
            className="absolute left-0 top-0 origin-top-left"
            style={{ width: safeWidth, height: safeHeight, transform: `scale(${scale})` }}
          >
            {/* Sample values, like the designer canvas, so data widgets are not blank. */}
            <WidgetSampleModeContext.Provider value>
              <RuntimeWidgetCanvas
                widgets={widgets}
                width={safeWidth}
                height={safeHeight}

                onClosePopup={noop}
              />
            </WidgetSampleModeContext.Provider>
          </div>
        )}
        {loading && <Skeleton className="absolute inset-0 rounded-none bg-secondary/60" />}
        {error && (
          <div className="absolute inset-0 grid place-items-center text-muted-foreground">
            <ImageOff size={16} />
          </div>
        )}
      </div>
      {error && <span className="sr-only">{t('designer.screensTab.previewFailed')}</span>}
    </div>
  )
})

/** Thumbnail of another screen: widgets are fetched once it scrolls into view. */
function SavedScreenThumbnail({ screen, className }: { screen: Screen; className?: string }) {
  const screenDefaults = useProject(screen.projectId).data
  const frameRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    const frame = frameRef.current
    if (visible || !frame) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setVisible(true)
      },
      { rootMargin: '200px' },
    )
    observer.observe(frame)
    return () => observer.disconnect()
  }, [visible])

  const widgetsQuery = useScreenWidgets(visible ? screen.id : undefined)
  return (
    <ThumbnailFrame
      frameRef={frameRef}
      width={screen.width}
      height={screen.height}
      background={screenBackground(screen, screenDefaults)}
      theme={screenThemeOf(screen.config, screenDefaults)}
      widgets={widgetsQuery.data}
      loading={!visible || widgetsQuery.isPending}
      error={widgetsQuery.isError}
      className={className}
    />
  )
}

/** Thumbnail of the screen being edited: follows unsaved changes in the designer store. */
function LiveScreenThumbnail({ screen, className }: { screen: Screen; className?: string }) {
  const screenDefaults = useProject(screen.projectId).data
  const liveScreen = useDesignerStore(selectScreen)
  const liveWidgets = useDesignerStore(selectWidgets)
  // Keep dragging on the canvas smooth: the thumbnail catches up when React is idle.
  const widgets = useDeferredValue(liveWidgets)
  const source = liveScreen?.id === screen.id ? liveScreen : null
  if (!source) return <SavedScreenThumbnail screen={screen} className={className} />
  return (
    <ThumbnailFrame
      width={source.width}
      height={source.height}
      background={screenBackground(source, screenDefaults)}
      theme={screenThemeOf(source.config, screenDefaults)}
      widgets={widgets}
      className={className}
    />
  )
}

export function ScreenThumbnail({
  screen,
  live = false,
  className,
}: {
  screen: Screen
  /** Render from the surrounding designer store (the screen open in the editor). */
  live?: boolean
  className?: string
}) {
  return live ? (
    <LiveScreenThumbnail screen={screen} className={className} />
  ) : (
    <SavedScreenThumbnail screen={screen} className={className} />
  )
}
