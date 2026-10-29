import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MouseEvent,
  type PointerEvent,
  type SetStateAction,
} from 'react'
import type { WidgetConfig } from '@/features/widgets/types'
import type { TableLayout, TagTableModel } from '@/features/widgets/utils/tag-table.utils'
import {
  DRAG_THRESHOLD,
  MAX_COLUMN_WIDTH,
  MAX_ROW_HEIGHT,
  MIN_COLUMN_WIDTH,
  MIN_ROW_HEIGHT,
} from '../constants/table-grid.constants'
import { reorderItems } from '../utils/table-grid-editor.utils'
import type { GridDrag, GridFocus, GridMenu, GridUpdate } from '../types/table-grid.types'

interface PointerOptions {
  model: TagTableModel
  layout: TableLayout
  setModel: (update: GridUpdate<TagTableModel>, group?: string) => void
  setFocus: Dispatch<SetStateAction<GridFocus>>
  setColumnWidth: (columnId: string, width: number | undefined) => void
  updateConfig: (patch: WidgetConfig) => void
}

/** Pointer gestures of the grid: right-click menu, drag to reorder rows / columns and resize handles. */
export function useTableGridPointer({
  model,
  layout,
  setModel,
  setFocus,
  setColumnWidth,
  updateConfig,
}: PointerOptions) {
  // Right-click menu of the grid (rows, columns and cells), positioned inside the grid frame.
  const [menu, setMenu] = useState<GridMenu>()
  const gridFrameRef = useRef<HTMLDivElement>(null)
  const openMenu = (event: MouseEvent<HTMLElement>, row: number, column: number) => {
    event.preventDefault()
    const frame = gridFrameRef.current?.getBoundingClientRect()
    if (!frame) return
    setFocus({ row, column })
    setMenu({ x: event.clientX - frame.left, y: event.clientY - frame.top, row, column })
  }
  useEffect(() => {
    if (!menu) return
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== 'Escape') return
      if (event instanceof globalThis.PointerEvent && (event.target as HTMLElement | null)?.closest('[role="menu"]'))
        return
      setMenu(undefined)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', close)
    window.addEventListener('wheel', close, { passive: true })
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', close)
      window.removeEventListener('wheel', close)
    }
  }, [menu])

  // Press and drag a row number or the grip on top of a column header to move that row or column.
  const [drag, setDrag] = useState<GridDrag>()
  const startReorder = (event: PointerEvent<HTMLElement>, kind: 'row' | 'column', from: number) => {
    if (event.button !== 0) return
    event.preventDefault()
    const startX = event.clientX
    const startY = event.clientY
    const selector = kind === 'row' ? '[data-row-index]' : '[data-column-index]'
    let moving = false
    let over = from
    const indexAt = (move: globalThis.PointerEvent) => {
      const cells = Array.from(gridFrameRef.current?.querySelectorAll<HTMLElement>(selector) ?? [])
      let found = cells.length - 1
      for (const [position, cell] of cells.entries()) {
        const rect = cell.getBoundingClientRect()
        if ((kind === 'row' ? move.clientY : move.clientX) < (kind === 'row' ? rect.bottom : rect.right)) {
          found = position
          break
        }
      }
      return Math.max(0, found)
    }
    const onMove = (move: globalThis.PointerEvent) => {
      if (!moving && Math.hypot(move.clientX - startX, move.clientY - startY) < DRAG_THRESHOLD) return
      moving = true
      over = indexAt(move)
      setDrag({ kind, from, over })
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      setDrag(undefined)
      if (!moving || over === from) return
      if (kind === 'row') {
        setModel((current) => ({ ...current, rows: reorderItems(current.rows, from, over) }))
        setFocus((current) => ({ ...current, row: over }))
      } else {
        setModel((current) => ({ ...current, columns: reorderItems(current.columns, from, over) }))
        setFocus((current) => ({ ...current, column: over }))
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  /** Dragging the right edge of a header sets the width of that column. */
  const startResize = (event: PointerEvent<HTMLElement>, columnId: string) => {
    event.preventDefault()
    event.stopPropagation()
    const cell = event.currentTarget.parentElement
    const startX = event.clientX
    const startWidth =
      model.columns.find((column) => column.id === columnId)?.width ?? cell?.getBoundingClientRect().width ?? 120
    const onMove = (move: globalThis.PointerEvent) => {
      const next = Math.round(startWidth + move.clientX - startX)
      setColumnWidth(columnId, Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, next)))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  /**
   * Dragging the bottom edge of a row number sets the height of every body row
   * (the corner cell sets the header row), like resizing rows in a spreadsheet.
   */
  const startRowResize = (event: PointerEvent<HTMLElement>, header: boolean) => {
    event.preventDefault()
    event.stopPropagation()
    const startY = event.clientY
    const startHeight = header ? layout.headerHeight : layout.rowHeight
    const key = header ? 'headerHeight' : 'rowHeight'
    const onMove = (move: globalThis.PointerEvent) => {
      updateConfig({
        [key]: Math.min(MAX_ROW_HEIGHT, Math.max(MIN_ROW_HEIGHT, Math.round(startHeight + move.clientY - startY))),
      })
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  return { menu, setMenu, gridFrameRef, openMenu, drag, startReorder, startResize, startRowResize }
}

export type TableGridPointer = ReturnType<typeof useTableGridPointer>
