import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { isActiveState } from '@/features/widgets/utils/widget-values.utils'
import { cn } from '@/utils/cn'
import type { MotionEffectKind } from '../../utils/motion-effects.utils'
import { numericOr } from '../../utils/motion-effect-output.utils'

/**
 * A small stage with a square doing the effect for the sample value: blinking,
 * spinning, turned, moved, sized or faded. Moves are scaled down to fit.
 */
export function MotionEffectPreview({
  kind,
  output,
  moveRange,
  periodMs,
  reverse,
}: {
  kind: MotionEffectKind
  output: unknown
  /** Largest move (px) the settings can reach, so the preview fits it in the stage. */
  moveRange: number
  periodMs?: number
  reverse?: boolean
}) {
  const { t } = useTranslation()
  const active = isActiveState(output)
  const style: CSSProperties & Record<`--${string}`, string> = {}
  let className = ''
  if (kind === 'blink' && active) {
    className = 'hmi-blink'
    style['--hmi-blink-period'] = `${periodMs ?? 1000}ms`
  } else if (kind === 'spin' && active) {
    className = 'hmi-spin'
    style['--hmi-spin-period'] = `${periodMs ?? 2000}ms`
    if (reverse) style.animationDirection = 'reverse'
  } else if (kind === 'rotate') {
    style.transform = `rotate(${numericOr(output, 0)}deg)`
  } else if (kind === 'moveX' || kind === 'moveY') {
    const travel = kind === 'moveX' ? 34 : 14
    const shift = (Math.max(-1, Math.min(1, numericOr(output, 0) / Math.max(1, moveRange))) * travel).toFixed(1)
    style.transform = kind === 'moveX' ? `translateX(${shift}px)` : `translateY(${shift}px)`
  } else if (kind === 'scale') {
    style.transform = `scale(${Math.max(0, Math.min(2.2, numericOr(output, 1)))})`
  } else if (kind === 'opacity') {
    style.opacity = Math.max(0, Math.min(1, numericOr(output, 1)))
  }
  const spinning = kind === 'spin' || kind === 'rotate'
  return (
    <div
      role="img"
      aria-label={t('designer.binding.motion.result')}
      className="relative flex h-12 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md border border-dashed border-border/70 bg-[repeating-conic-gradient(var(--color-muted)_0_25%,transparent_0_50%)] bg-[length:10px_10px]"
    >
      <div
        className={cn(
          'size-5 rounded-sm bg-primary shadow-sm transition-[transform,opacity] duration-300',
          spinning && 'border-t-4 border-primary-foreground/70',
          className,
        )}
        style={style}
      />
    </div>
  )
}
