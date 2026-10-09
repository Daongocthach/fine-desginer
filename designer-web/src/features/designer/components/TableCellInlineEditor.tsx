import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useStableCallback } from '@/hooks/useStableCallback'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import {
  adjacentTableCell,
  tableCellText,
  withTableCellText,
  type TableCellMove,
} from '@/features/widgets/utils/tag-table.utils'

interface TableCellInlineEditorProps {
  widget: Pick<DesignerWidget, 'id' | 'config'>
  cellKey: string
  zoom: number
  /** New table config after typing (only called when the text changed). */
  onCommit: (config: WidgetConfig) => void
  /** Tab / Enter: go on to the neighbour cell (undefined past the first or last cell). */
  onMove: (cellKey: string | undefined) => void
  onClose: () => void
}

/** Screen box and font of the cell, read once when the editor opens. */
function measureCell(widgetId: string, cellKey: string, zoom: number): CSSProperties | null {
  const cell = document.querySelector<HTMLElement>(`[data-widget-id="${widgetId}"] [data-table-cell="${cellKey}"]`)
  if (!cell) return null
  const rect = cell.getBoundingClientRect()
  const text = cell.firstElementChild?.firstElementChild ?? cell
  const computed = window.getComputedStyle(text)
  const fontSize = Number.parseFloat(computed.fontSize)
  return {
    left: rect.left,
    top: rect.top,
    width: Math.max(rect.width, 48),
    height: Math.max(rect.height, 24),
    fontSize: Number.isFinite(fontSize) ? Math.max(11, fontSize * zoom) : 13,
    fontWeight: computed.fontWeight,
    textAlign: computed.textAlign as CSSProperties['textAlign'],
  }
}

/**
 * Types the text of a table cell (header or body) right on the canvas, over
 * the cell itself. Enter / Shift+Enter commit and go down / up, Tab /
 * Shift+Tab commit and go to the next / previous cell, Escape cancels, and
 * leaving the field (click elsewhere, scroll) commits. Mount it with a `key`
 * per cell: the position is read once when it opens.
 */
export function TableCellInlineEditor({
  widget,
  cellKey,
  zoom,
  onCommit,
  onMove,
  onClose,
}: TableCellInlineEditorProps) {
  const { t } = useTranslation()
  const [initial] = useState(() => tableCellText(widget.config, cellKey, t))
  const [value, setValue] = useState(initial)
  const [box] = useState(() => measureCell(widget.id, cellKey, zoom))
  const doneRef = useRef(false)

  const finish = useStableCallback((commit: boolean, move?: TableCellMove) => {
    if (doneRef.current) return
    doneRef.current = true
    if (commit && value !== initial) {
      const next = withTableCellText(widget.config, cellKey, value, t)
      if (next) onCommit(next)
    }
    if (move) onMove(adjacentTableCell(widget.config, cellKey, move, t))
    else onClose()
  })

  useEffect(() => {
    // The cell is gone (row removed meanwhile): nothing to edit.
    if (!box) finish(false)
  }, [box, finish])

  // Scrolling or zooming the canvas moves the cell away from the field: commit and close.
  useEffect(() => {
    const close = () => finish(true)
    window.addEventListener('wheel', close, { passive: true })
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('wheel', close)
      window.removeEventListener('resize', close)
    }
  }, [finish])

  if (!box) return null
  return createPortal(
    <input
      // Opened by a double-click on the cell: typing starts right away.
      autoFocus
      value={value}
      aria-label={t('designer.tableCell.inlineEdit')}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(true)}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        // Keep Delete, arrows, ⌘Z… inside the field instead of the canvas shortcuts.
        event.stopPropagation()
        if (event.key === 'Escape') {
          event.preventDefault()
          finish(false)
        } else if (event.key === 'Enter') {
          event.preventDefault()
          finish(true, event.shiftKey ? 'up' : 'down')
        } else if (event.key === 'Tab') {
          event.preventDefault()
          finish(true, event.shiftKey ? 'prev' : 'next')
        }
      }}
      style={{ position: 'fixed', ...box }}
      className="z-[90] rounded-sm border-2 border-primary bg-background px-1.5 text-foreground shadow-lg outline-none"
    />,
    document.body,
  )
}
