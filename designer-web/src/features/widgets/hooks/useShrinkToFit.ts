import { useLayoutEffect, useRef, useState } from 'react'
import type { TextStyle } from '../utils/text-style.utils'
import { calculateShrunkFontSize, MIN_SHRINK_FONT_SIZE } from '../utils/shrink-text.utils'

export interface UseShrinkToFitOptions {
  text: string
  style: TextStyle
  enabled: boolean
  minFontSize?: number
}

/**
 * Dynamically scales down font size so single-line text fits inside its container box:
 * - Single line
 * - Never larger than configured font size
 * - Sensible minimum font size
 * - Reacts to container resize, live value changes and config edits
 */
export function useShrinkToFit({ text, style, enabled, minFontSize = MIN_SHRINK_FONT_SIZE }: UseShrinkToFitOptions) {
  const containerRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLSpanElement>(null)
  const [shrunkFontSize, setShrunkFontSize] = useState<number | null>(null)

  const configuredSize = style.fontSize

  useLayoutEffect(() => {
    if (!enabled) {
      return
    }

    const container = containerRef.current
    const textEl = textRef.current
    if (!container || !textEl || !text) {
      return
    }

    const evaluate = () => {
      // Layout sizes, not getBoundingClientRect(): the canvas zoom and the runtime
      // stage scale are CSS transforms and must not change the result.
      const boxWidth = container.clientWidth
      const boxHeight = container.clientHeight

      const textWidth = Math.max(textEl.scrollWidth, textEl.offsetWidth)
      const textHeight = Math.max(textEl.scrollHeight, textEl.offsetHeight)

      if (boxWidth <= 0 || boxHeight <= 0 || textWidth <= 0 || textHeight <= 0) {
        return
      }

      setShrunkFontSize((current) => {
        const activeSize = current ?? configuredSize
        const next = calculateShrunkFontSize({
          configuredFontSize: configuredSize,
          currentFontSize: activeSize,
          textWidth,
          textHeight,
          boxWidth,
          boxHeight,
          minFontSize,
        })
        return next === configuredSize ? null : next === current ? current : next
      })
    }

    evaluate()

    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(evaluate)
    observer.observe(container)
    return () => observer.disconnect()
  }, [enabled, text, configuredSize, minFontSize, style.fontFamily, style.fontWeight, style.letterSpacing])

  const fontSize = enabled && shrunkFontSize !== null ? shrunkFontSize : configuredSize

  return {
    containerRef,
    textRef,
    fontSize,
  }
}
