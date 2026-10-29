import { useMemo, useState } from 'react'
import type { DesignerWidget, WidgetPatch } from '@/features/widgets/types'
import { round1Dec } from '../components/inspector/figma-design/figma-design.utils'

/** Width / height setters that keep the aspect ratio while the ratio lock is on. */
export function useRatioLockedSize(widget: DesignerWidget, onChange: (patch: WidgetPatch) => void) {
  const [ratioLocked, setRatioLocked] = useState(false)
  const ratio = useMemo(
    () => (widget.width > 0 && widget.height > 0 ? widget.width / widget.height : 1),
    [widget.width, widget.height],
  )

  const setWidth = (width: number) => {
    const w = round1Dec(width)
    onChange(ratioLocked ? { width: w, height: Math.max(1, round1Dec(w / ratio)) } : { width: w })
  }
  const setHeight = (height: number) => {
    const h = round1Dec(height)
    onChange(ratioLocked ? { height: h, width: Math.max(1, round1Dec(h * ratio)) } : { height: h })
  }
  const toggleRatioLocked = () => setRatioLocked(!ratioLocked)

  return { ratioLocked, toggleRatioLocked, setWidth, setHeight }
}
