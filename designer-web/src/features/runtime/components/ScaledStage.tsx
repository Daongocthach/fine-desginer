import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { paintToCss } from '@/common/utils/color-paint.utils'
import type { ScreenTheme } from '@/features/screens/utils/screen-theme.utils'
import { useProjectThemeVars } from '@/features/widgets/hooks/useProjectDesign'
import { cn } from '@/utils/cn'
import { stageScale, type ScreenScaleMode } from '../utils/runtime-stage.utils'

interface ScaledStageProps {
  width: number
  height: number
  background?: string | null
  theme?: ScreenTheme
  mode: ScreenScaleMode
  children: ReactNode
}

/**
 * The screen at design size, scaled to the area it is shown in (runtime and
 * preview). Widgets keep their design coordinates; pointer events follow the
 * CSS transform.
 */
export function ScaledStage({ width, height, background, theme = 'light', mode, children }: ScaledStageProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ width: 0, height: 0 })

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const update = () =>
      setView((current) =>
        current.width === element.clientWidth && current.height === element.clientHeight
          ? current
          : { width: element.clientWidth, height: element.clientHeight },
      )
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const scale = stageScale(mode, view, { width, height })
  const themeVars = useProjectThemeVars(theme)
  const scaled = scale.x !== 1 || scale.y !== 1
  return (
    <div
      ref={ref}
      data-scale-mode={mode}
      className={cn(
        'relative h-full w-full',
        mode === 'fit' || mode === 'stretch' ? 'overflow-hidden' : 'overflow-auto',
        mode === 'fit' && 'flex items-center justify-center',
      )}
    >
      <div className="relative isolate shrink-0" style={{ width: width * scale.x, height: height * scale.y }}>
        <div
          data-hmi-theme={theme}
          className="relative origin-top-left overflow-hidden"
          style={{
            ...themeVars,
            width,
            height,
            ...paintToCss(background || '#ffffff', 'background'),
            transform: scaled ? `scale(${scale.x}, ${scale.y})` : undefined,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
