import type { DesignerWidget } from '@/features/widgets/types'
import type { AutoLayoutAlign, AutoLayoutJustify } from '../../../types/auto-layout.types'
import type { AlignMode } from './figma-design.types'

export const round1Dec = (val: number): number => Math.round(val * 10) / 10

interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

/** X/Y of `widget` aligned to `mode` inside `bounds` (its parent or the screen). */
export function alignWithin(
  widget: Pick<DesignerWidget, 'x' | 'y' | 'width' | 'height'>,
  bounds: Bounds,
  mode: AlignMode,
): { x: number; y: number } {
  let { x, y } = widget
  if (mode === 'left') x = bounds.x
  if (mode === 'hcenter') x = round1Dec(bounds.x + (bounds.width - widget.width) / 2)
  if (mode === 'right') x = round1Dec(bounds.x + bounds.width - widget.width)
  if (mode === 'top') y = bounds.y
  if (mode === 'vcenter') y = round1Dec(bounds.y + (bounds.height - widget.height) / 2)
  if (mode === 'bottom') y = round1Dec(bounds.y + bounds.height - widget.height)
  return { x, y }
}

/** Align / justify of a cell in the 3x3 alignment matrix. */
export function matrixCellToAlign(row: number, col: number): { align: AutoLayoutAlign; justify: AutoLayoutJustify } {
  const align: AutoLayoutAlign = row === 0 ? 'start' : row === 1 ? 'center' : 'end'
  const justify: AutoLayoutJustify = col === 0 ? 'start' : col === 1 ? 'center' : 'end'
  return { align, justify }
}

/** Row / column of the 3x3 alignment matrix matching `align` / `justify`. */
export function alignToMatrixCell(align?: AutoLayoutAlign, justify?: AutoLayoutJustify): { row: number; col: number } {
  return {
    row: align === 'end' ? 2 : align === 'center' ? 1 : 0,
    col: justify === 'end' ? 2 : justify === 'center' ? 1 : 0,
  }
}

/** CSS `text-decoration` for the underline / strikethrough flags. */
export function textDecorationValue(underline: boolean, strikethrough: boolean): string {
  const parts = [underline && 'underline', strikethrough && 'line-through'].filter(Boolean)
  return parts.length > 0 ? parts.join(' ') : 'none'
}
