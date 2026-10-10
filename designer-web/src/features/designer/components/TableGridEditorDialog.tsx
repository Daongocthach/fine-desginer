import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Download, GripVertical, Link2, Plus, Search, Unlink } from 'lucide-react'
import { NumberInput } from '@/common/components/ui/number-input'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/common/components/ui/alert-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { TableStyleFields } from './inspector/TableStyleFields'
import { Input } from '@/common/components/ui/input'
import { ColorControl, PropRow } from './inspector/InspectorControls'
import { configString } from '../utils/inspector.utils'
import { ColumnAlignStrip } from './inspector/TableColumnSections'
import { TableGridContextMenu } from './TableGridContextMenu'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { useProjectTags } from '@/features/tags/hooks'
import type { DesignerTag, DesignerWidget, WidgetBinding, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import {
  commitTableModel,
  isMultiCellPaste,
  newTableColumn,
  newTableRow,
  parseClipboardGrid,
  pasteTableGrid,
} from '@/features/widgets/utils/table-edit.utils'
import {
  TAG_TABLE_COLUMN_FILLS,
  TAG_TABLE_MAX_COLUMNS,
  TAG_TABLE_MAX_ROWS,
  bindCell,
  cellBindingIndex,
  cellBindingProperty,
  parseCellBindingProperty,
  columnFill,
  defaultColumnAlign,
  moveItem,
  tagTableModel,
  TABLE_DEFAULTS,
  tableCellKey,
  tableLayout,
  tableCellOverrides,
  unbindCell,
  withTableCellStyle,
  withColumnAlign,
  withColumnFill,
  type TagTableColumnFill,
  type TagTableModel,
} from '@/features/widgets/utils/tag-table.utils'
import { cn } from '@/utils/cn'
import { TagPicker } from './TagPicker'

const NO_TAGS: DesignerTag[] = []
/** Narrowest column the drag handle can produce (the stored minimum is 16px). */
const MIN_COLUMN_WIDTH = 40
const MAX_COLUMN_WIDTH = 2000
/** Width of a column without its own width, as drawn in the editor. */
const DEFAULT_COLUMN_WIDTH = 140
/** Drag payload of a variable dragged from the tag list onto a cell. */
const TAG_DRAG_MIME = 'application/x-fine-table-tag'
/** Row-number column of the editor grid. */
const GUTTER_WIDTH = 44
/** Width of the "+" column after the last column. */
const ADD_COLUMN_WIDTH = 36

function bodyFontSize(config: WidgetConfig): number {
  return typeof config.fontSize === 'number' ? config.fontSize : TABLE_DEFAULTS.fontSize
}
const MIN_ROW_HEIGHT = 16
/** Pointer distance before a press on a row number or column grip becomes a drag. */
const DRAG_THRESHOLD = 4
const MAX_ROW_HEIGHT = 200

interface TableGridEditorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  widget: DesignerWidget
  projectId?: string
  /** Applies the edited table as one widget patch (one undo step). */
  onApply: (patch: WidgetPatch) => void
}

/**
 * Editor of a status table in one dialog. "Content" is a spreadsheet of the
 * cells (text or tag per cell, paste from Excel, drag a header edge to size a
 * column) or, for a tag list, its filter and columns. "Style" holds the title,
 * paging, header, body, lines and border. Edits stay in a draft until "Apply".
 */
export function TableGridEditorDialog({ open, onOpenChange, ...props }: TableGridEditorDialogProps) {
  return open ? <GridEditorBody {...props} onClose={() => onOpenChange(false)} /> : null
}

/** Open right-click menu: position inside the grid frame and the clicked cell (`row` -1: header row). */
interface GridMenu {
  x: number
  y: number
  row: number
  column: number
}

interface Focus {
  /** -1: header row. */
  row: number
  column: number
}

function GridEditorBody({
  widget,
  projectId,
  onApply,
  onClose,
}: Omit<TableGridEditorDialogProps, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const { t } = useTranslation()
  const [model, setModel] = useState<TagTableModel>(() => {
    const stored = tagTableModel(widget.config, t)
    return { columns: stored.columns, rows: stored.rows }
  })
  const [bindings, setBindings] = useState<WidgetBinding[]>(() => widget.bindings ?? [])
  // The project's variables are loaded on demand (the "load" button), or at once when the table already has tags.
  const [tagsRequested, setTagsRequested] = useState(false)
  const [tagSearch, setTagSearch] = useState('')
  const tagsEnabled = tagsRequested || bindings.some((binding) => parseCellBindingProperty(binding.property))
  const tagsQuery = useProjectTags(projectId, tagsEnabled)
  const allTags = tagsQuery.data ?? NO_TAGS
  const tags = useMemo(() => allTags.filter((tag) => tagBelongsToProject(tag, projectId)), [allTags, projectId])
  const tagById = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags])
  const [focus, setFocus] = useState<Focus>({ row: model.rows.length ? 0 : -1, column: 0 })
  const [cellStyles, setCellStyles] = useState(widget.config.cellStyles)
  // Table-level settings edited in the dialog (title, paging, header, lines, row source...).
  const [styleDraft, setStyleDraft] = useState<WidgetConfig>({})
  const [initial] = useState(() => JSON.stringify({ model, bindings, cellStyles, styleDraft }))
  const dirty = JSON.stringify({ model, bindings, cellStyles, styleDraft }) !== initial
  const [confirmClose, setConfirmClose] = useState(false)
  const [pasteNotice, setPasteNotice] = useState(false)
  const requestClose = () => (dirty ? setConfirmClose(true) : onClose())
  const bindingIndex = cellBindingIndex(bindings)
  const newColumnLabel = t('designer.properties.tagTable.newColumn')

  const viewConfig = useMemo<WidgetConfig>(() => ({ ...widget.config, ...styleDraft }), [widget.config, styleDraft])
  const updateConfig = (patch: WidgetConfig) => setStyleDraft((current) => ({ ...current, ...patch }))
  const layout = tableLayout(viewConfig)
  const visibleTags = useMemo(() => {
    const query = tagSearch.trim().toLowerCase()
    if (!query) return tags
    return tags.filter((tag) =>
      [tag.name, tag.address, tag.dataType].some((value) => value?.toLowerCase().includes(query)),
    )
  }, [tags, tagSearch])

  const focusedRow = focus.row >= 0 ? model.rows[focus.row] : undefined
  const focusedColumn = model.columns[focus.column]
  const focusedBinding =
    focusedRow && focusedColumn ? bindingIndex.get(cellBindingProperty(focusedRow.id, focusedColumn.id)) : undefined

  const inputId = (row: number, column: number) => `${widget.id}-grid-${row}-${column}`
  const focusCell = (row: number, column: number) =>
    window.requestAnimationFrame(() => document.getElementById(inputId(row, column))?.focus())

  const setText = (row: number, column: number, text: string) => {
    const columnId = model.columns[column]?.id
    if (!columnId) return
    setModel((current) =>
      row === -1
        ? {
            ...current,
            columns: current.columns.map((item) => (item.id === columnId ? { ...item, label: text } : item)),
          }
        : {
            ...current,
            rows: current.rows.map((item, index) =>
              index === row ? { ...item, cells: { ...item.cells, [columnId]: { text } } } : item,
            ),
          },
    )
  }

  const insertRow = (index: number) => {
    if (model.rows.length >= TAG_TABLE_MAX_ROWS) return
    const column = Math.max(0, Math.min(focus.column, model.columns.length - 1))
    setModel((current) => ({
      ...current,
      rows: [...current.rows.slice(0, index), newTableRow(current), ...current.rows.slice(index)],
    }))
    setFocus({ row: index, column })
    focusCell(index, column)
  }

  const insertColumn = (index: number) => {
    if (model.columns.length >= TAG_TABLE_MAX_COLUMNS) return
    setModel((current) => ({
      ...current,
      columns: [
        ...current.columns.slice(0, index),
        newTableColumn(current, newColumnLabel),
        ...current.columns.slice(index),
      ],
    }))
    setFocus({ row: -1, column: index })
    focusCell(-1, index)
  }

  const removeRowAt = (index: number) => {
    setModel((current) => ({ ...current, rows: current.rows.filter((_, position) => position !== index) }))
    setFocus({ row: Math.min(index, model.rows.length - 2), column: focus.column })
  }

  const removeColumnAt = (index: number) => {
    if (model.columns.length <= 1) return
    setModel((current) => ({ ...current, columns: current.columns.filter((_, position) => position !== index) }))
    setFocus({ row: focus.row, column: Math.min(index, model.columns.length - 2) })
  }

  const moveRowAt = (index: number, offset: -1 | 1) => {
    setModel((current) => ({ ...current, rows: moveItem(current.rows, index, offset) }))
    setFocus({ row: index + offset, column: focus.column })
  }

  const moveColumnAt = (index: number, offset: -1 | 1) => {
    setModel((current) => ({ ...current, columns: moveItem(current.columns, index, offset) }))
    setFocus({ row: focus.row, column: index + offset })
  }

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
  const [drag, setDrag] = useState<{ kind: 'row' | 'column'; from: number; over: number }>()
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
      const reorder = <T,>(items: T[]) => {
        const next = [...items]
        const [item] = next.splice(from, 1)
        next.splice(over, 0, item)
        return next
      }
      if (kind === 'row') {
        setModel((current) => ({ ...current, rows: reorder(current.rows) }))
        setFocus((current) => ({ ...current, row: over }))
      } else {
        setModel((current) => ({ ...current, columns: reorder(current.columns) }))
        setFocus((current) => ({ ...current, column: over }))
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const menuCellKey = (target: GridMenu) => {
    const column = model.columns[target.column]
    if (!column) return undefined
    if (target.row < 0) return tableCellKey({ kind: 'header', columnId: column.id })
    const row = model.rows[target.row]
    return row ? tableCellKey({ kind: 'body', rowId: row.id, columnId: column.id }) : undefined
  }
  const menuHasColors = (target: GridMenu) => {
    const key = menuCellKey(target)
    if (!key) return false
    const overrides = tableCellOverrides({ ...viewConfig, cellStyles }, key)
    return overrides.color !== undefined || overrides.background !== undefined
  }

  const setColumnWidth = (columnId: string, width: number | undefined) =>
    setModel((current) => ({
      ...current,
      columns: current.columns.map((col) => (col.id === columnId ? { ...col, width } : col)),
    }))

  // Colors of the focused cell (its own override, else what the table gives it).
  const focusedKey = focusedColumn
    ? focusedRow
      ? tableCellKey({ kind: 'body', rowId: focusedRow.id, columnId: focusedColumn.id })
      : tableCellKey({ kind: 'header', columnId: focusedColumn.id })
    : undefined
  const focusedOverrides = focusedKey ? tableCellOverrides({ ...viewConfig, cellStyles }, focusedKey) : {}
  const setCellStyle = (patch: WidgetConfig) => {
    if (!focusedKey) return
    setCellStyles(withTableCellStyle({ ...viewConfig, cellStyles }, focusedKey, patch))
  }
  const defaultTextColor = focusedRow
    ? configString(viewConfig, 'textColor', '#334155')
    : configString(viewConfig, 'headerColor', '#475569')
  const defaultBackground = focusedRow ? '#ffffff' : configString(viewConfig, 'headerBackground', '#f1f5f9')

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

  const handlePaste = (event: ClipboardEvent<HTMLElement>, row: number, column: number) => {
    const text = event.clipboardData.getData('text/plain')
    if (!isMultiCellPaste(text)) return
    event.preventDefault()
    const grid = parseClipboardGrid(text)
    setPasteNotice(
      row + grid.length > TAG_TABLE_MAX_ROWS ||
        column + Math.max(...grid.map((line) => line.length)) > TAG_TABLE_MAX_COLUMNS,
    )
    // A paste never silently overwrites a live tag: preserve its binding and fallback text.
    setModel((current) => {
      const next = pasteTableGrid(current, row, column, grid, newColumnLabel)
      for (const item of next.rows) {
        const original = current.rows.find((source) => source.id === item.id)
        for (const col of next.columns) {
          if (bindingIndex.has(cellBindingProperty(item.id, col.id))) {
            if (original?.cells[col.id]) item.cells[col.id] = original.cells[col.id]
            else delete item.cells[col.id]
          }
        }
      }
      return next
    })
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>, row: number, column: number) => {
    if (event.key === 'Tab') {
      const index = (row + 1) * model.columns.length + column + (event.shiftKey ? -1 : 1)
      if (index < 0 || index >= (model.rows.length + 1) * model.columns.length) return
      event.preventDefault()
      focusCell(Math.floor(index / model.columns.length) - 1, index % model.columns.length)
      return
    }
    if (event.key !== 'Enter') return
    event.preventDefault()
    const next = event.shiftKey ? row - 1 : row + 1
    if (next < -1) return
    if (next >= model.rows.length) {
      // Enter on the last row adds a row, like a spreadsheet.
      if (model.rows.length >= TAG_TABLE_MAX_ROWS) return
      setModel((current) => ({ ...current, rows: [...current.rows, newTableRow(current)] }))
    }
    setFocus({ row: next, column })
    focusCell(next, column)
  }

  /** Config of the draft table, the base of the column helpers that edit `columns` and `cellStyles`. */
  const draftConfig = (): WidgetConfig => ({
    ...viewConfig,
    cellStyles,
    columns: model.columns,
    rows: model.rows,
  })

  const cellInputClass =
    'h-full w-full min-w-0 border-0 bg-transparent px-2 text-[inherit] leading-none text-inherit outline-none placeholder:text-muted-foreground/60 focus:bg-primary/5'

  const headerFontSize =
    typeof viewConfig.headerFontSize === 'number' ? viewConfig.headerFontSize : bodyFontSize(viewConfig)
  const headerBackground = configString(viewConfig, 'headerBackground', '#f1f5f9')
  const headerColor = configString(viewConfig, 'headerColor', '#475569')
  const textColor = configString(viewConfig, 'textColor', '#334155')
  const gridLinesColor = configString(viewConfig, 'dividerColor', '#e2e8f0')
  const striped = viewConfig.striped === true
  const columnWidth = (width: number | undefined) => width ?? DEFAULT_COLUMN_WIDTH
  const canAddColumn = model.columns.length < TAG_TABLE_MAX_COLUMNS
  const canAddRow = model.rows.length < TAG_TABLE_MAX_ROWS
  const tableWidth =
    GUTTER_WIDTH +
    model.columns.reduce((sum, column) => sum + columnWidth(column.width), 0) +
    (canAddColumn ? ADD_COLUMN_WIDTH : 0)
  const sectionTitle = 'text-[11px] font-semibold uppercase tracking-wider text-muted-foreground'

  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) requestClose()
        }}
      >
        <DialogContent
          aria-describedby={undefined}
          className="flex h-[90vh] w-[min(1280px,96vw)] max-w-none flex-col gap-0 overflow-hidden p-0"
        >
          <DialogHeader className="border-b border-border px-5 py-3">
            <DialogTitle className="text-base">{t('designer.tableGrid.title')}</DialogTitle>
          </DialogHeader>

          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px]">
            <section className="flex min-h-0 min-w-0 flex-col gap-3 bg-muted/40 p-4">
              <div ref={gridFrameRef} className="relative min-h-0 flex-1">
                <div className="h-full overflow-auto rounded-xl border border-border bg-white shadow-inner">
                  <table
                    className="border-collapse text-slate-700"
                    style={{ width: tableWidth, tableLayout: 'fixed', fontSize: bodyFontSize(viewConfig) }}
                  >
                    <colgroup>
                      <col style={{ width: GUTTER_WIDTH }} />
                      {model.columns.map((column) => (
                        <col key={column.id} style={{ width: columnWidth(column.width) }} />
                      ))}
                      {canAddColumn && <col style={{ width: ADD_COLUMN_WIDTH }} />}
                    </colgroup>
                    <thead className="sticky top-0 z-20">
                      <tr style={{ height: layout.headerHeight, background: headerBackground, color: headerColor }}>
                        <th
                          scope="col"
                          className="relative border border-slate-200 bg-slate-100 text-[10px] font-medium text-slate-400"
                          style={{ borderColor: gridLinesColor }}
                        >
                          #
                          <span
                            role="separator"
                            aria-orientation="horizontal"
                            aria-label={t('designer.tableGrid.resizeHeaderRow')}
                            onPointerDown={(event) => startRowResize(event, true)}
                            className="absolute bottom-0 left-0 z-10 h-1.5 w-full cursor-row-resize touch-none hover:bg-primary/50"
                          />
                        </th>
                        {model.columns.map((column, columnIndex) => {
                          const key = tableCellKey({ kind: 'header', columnId: column.id })
                          const override = tableCellOverrides({ ...viewConfig, cellStyles }, key)
                          return (
                            <th
                              key={column.id}
                              scope="col"
                              data-column-index={columnIndex}
                              onContextMenu={(event) => openMenu(event, -1, columnIndex)}
                              className={cn(
                                'relative border p-0 text-left font-semibold',
                                drag?.kind === 'column' && drag.from === columnIndex && 'opacity-40',
                                drag?.kind === 'column' &&
                                  drag.over === columnIndex &&
                                  drag.from !== columnIndex &&
                                  'ring-2 ring-inset ring-primary',
                                focus.row === -1 &&
                                  focus.column === columnIndex &&
                                  'outline-2 -outline-offset-2 outline-primary',
                              )}
                              style={{
                                borderColor: gridLinesColor,
                                fontSize: headerFontSize,
                                background: typeof override.background === 'string' ? override.background : undefined,
                                color: typeof override.color === 'string' ? override.color : undefined,
                                opacity: viewConfig.showColumnHeader === false ? 0.55 : undefined,
                              }}
                            >
                              <span
                                title={t('designer.tableGrid.dragColumn', { column: column.label })}
                                data-drag-grip="column"
                                onPointerDown={(event) => startReorder(event, 'column', columnIndex)}
                                className={cn(
                                  'absolute left-0 top-0 z-10 h-1.5 w-full cursor-grab touch-none transition-colors hover:bg-primary/40 active:cursor-grabbing',
                                  focus.row === -1 && focus.column === columnIndex && 'bg-primary/40',
                                )}
                              />
                              <input
                                id={inputId(-1, columnIndex)}
                                value={column.label}
                                aria-label={t('designer.properties.tagTable.columnName', { index: columnIndex + 1 })}
                                onFocus={() => setFocus({ row: -1, column: columnIndex })}
                                onChange={(event) => setText(-1, columnIndex, event.target.value)}
                                onPaste={(event) => handlePaste(event, -1, columnIndex)}
                                onKeyDown={(event) => handleKeyDown(event, -1, columnIndex)}
                                style={{ textAlign: defaultColumnAlign(column) }}
                                className={cn(cellInputClass, 'font-semibold')}
                              />
                              <span
                                role="separator"
                                aria-orientation="vertical"
                                aria-label={t('designer.tableGrid.resizeColumn', { column: column.label })}
                                onPointerDown={(event) => startResize(event, column.id)}
                                onDoubleClick={() => setColumnWidth(column.id, undefined)}
                                className="absolute right-0 top-0 z-10 h-full w-1.5 cursor-col-resize touch-none hover:bg-primary/50"
                              />
                            </th>
                          )
                        })}
                        {canAddColumn && (
                          <th
                            scope="col"
                            className="border p-0"
                            style={{ borderColor: gridLinesColor, background: headerBackground }}
                          >
                            <button
                              type="button"
                              onClick={() => insertColumn(model.columns.length)}
                              aria-label={t('designer.tableGrid.addColumn')}
                              title={t('designer.tableGrid.addColumn')}
                              className="flex h-full w-full cursor-pointer items-center justify-center opacity-50 transition-opacity hover:bg-primary/10 hover:text-primary hover:opacity-100"
                              style={{ color: headerColor }}
                            >
                              <Plus size={14} aria-hidden="true" />
                            </button>
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody style={{ color: textColor }}>
                      {model.rows.map((row, rowIndex) => (
                        <tr
                          key={row.id}
                          data-row-index={rowIndex}
                          className={cn(drag?.kind === 'row' && drag.from === rowIndex && 'opacity-40')}
                          style={{
                            height: layout.rowHeight,
                            background: striped && rowIndex % 2 === 1 ? 'rgba(148, 163, 184, 0.10)' : undefined,
                          }}
                        >
                          <th
                            scope="row"
                            title={t('designer.tableGrid.dragRow', { row: rowIndex + 1 })}
                            onContextMenu={(event) => openMenu(event, rowIndex, Math.max(0, focus.column))}
                            onPointerDown={(event) => {
                              setFocus({ row: rowIndex, column: Math.max(0, focus.column) })
                              startReorder(event, 'row', rowIndex)
                            }}
                            className={cn(
                              'relative cursor-grab touch-none select-none border bg-slate-100 text-center text-[10px] font-medium text-slate-400 active:cursor-grabbing',
                              focus.row === rowIndex && 'bg-primary/15 text-primary',
                              drag?.kind === 'row' &&
                                drag.over === rowIndex &&
                                drag.from !== rowIndex &&
                                'ring-2 ring-inset ring-primary',
                            )}
                            style={{ borderColor: gridLinesColor }}
                          >
                            {rowIndex + 1}
                            <span
                              role="separator"
                              aria-orientation="horizontal"
                              aria-label={t('designer.tableGrid.resizeRows')}
                              onPointerDown={(event) => startRowResize(event, false)}
                              className="absolute bottom-0 left-0 z-10 h-1.5 w-full cursor-row-resize touch-none hover:bg-primary/50"
                            />
                          </th>
                          {model.columns.map((column, columnIndex) => {
                            const binding = bindingIndex.get(cellBindingProperty(row.id, column.id))
                            const tag = binding?.tagId ? tagById.get(binding.tagId) : undefined
                            const label = t('designer.tableGrid.cellLabel', {
                              row: rowIndex + 1,
                              column: column.label || columnIndex + 1,
                            })
                            const override = tableCellOverrides(
                              { ...viewConfig, cellStyles },
                              tableCellKey({ kind: 'body', rowId: row.id, columnId: column.id }),
                            )
                            const selected = focus.row === rowIndex && focus.column === columnIndex
                            return (
                              <td
                                key={column.id}
                                onContextMenu={(event) => openMenu(event, rowIndex, columnIndex)}
                                onDragOver={(event) => {
                                  if (event.dataTransfer.types.includes(TAG_DRAG_MIME)) event.preventDefault()
                                }}
                                onDrop={(event) => {
                                  const tagId = event.dataTransfer.getData(TAG_DRAG_MIME)
                                  if (!tagId) return
                                  event.preventDefault()
                                  setBindings((current) => bindCell(current, widget.id, row.id, column.id, tagId))
                                  setFocus({ row: rowIndex, column: columnIndex })
                                }}
                                className={cn('border p-0', selected && 'outline-2 -outline-offset-2 outline-primary')}
                                style={{
                                  borderColor: gridLinesColor,
                                  background: typeof override.background === 'string' ? override.background : undefined,
                                  color: typeof override.color === 'string' ? override.color : undefined,
                                }}
                              >
                                {binding?.tagId ? (
                                  <button
                                    id={inputId(rowIndex, columnIndex)}
                                    type="button"
                                    onFocus={() => setFocus({ row: rowIndex, column: columnIndex })}
                                    onClick={() => setFocus({ row: rowIndex, column: columnIndex })}
                                    onKeyDown={(event) => handleKeyDown(event, rowIndex, columnIndex)}
                                    onPaste={(event) => handlePaste(event, rowIndex, columnIndex)}
                                    aria-label={`${label}: ${tag?.name ?? binding.tagId}`}
                                    className="flex h-full w-full min-w-0 cursor-pointer items-center gap-1 px-2 text-left font-mono text-[0.92em] font-medium text-primary outline-none focus:bg-primary/5"
                                  >
                                    <Link2 size={11} aria-hidden="true" className="shrink-0" />
                                    <span className="truncate">{tag?.name ?? binding.tagId}</span>
                                  </button>
                                ) : (
                                  <input
                                    id={inputId(rowIndex, columnIndex)}
                                    value={row.cells[column.id]?.text ?? ''}
                                    aria-label={label}
                                    onFocus={() => setFocus({ row: rowIndex, column: columnIndex })}
                                    onChange={(event) => setText(rowIndex, columnIndex, event.target.value)}
                                    onPaste={(event) => handlePaste(event, rowIndex, columnIndex)}
                                    onKeyDown={(event) => handleKeyDown(event, rowIndex, columnIndex)}
                                    style={{ textAlign: defaultColumnAlign(column) }}
                                    className={cellInputClass}
                                  />
                                )}
                              </td>
                            )
                          })}
                          {canAddColumn && (
                            <td
                              className="border bg-slate-50"
                              style={{ borderColor: gridLinesColor }}
                              aria-hidden="true"
                            />
                          )}
                        </tr>
                      ))}
                      {canAddRow && (
                        <tr style={{ height: layout.rowHeight }}>
                          <th
                            scope="row"
                            className="border bg-slate-100"
                            style={{ borderColor: gridLinesColor }}
                            aria-hidden="true"
                          />
                          <td
                            colSpan={model.columns.length}
                            className="border bg-slate-50 p-0"
                            style={{ borderColor: gridLinesColor }}
                          >
                            <button
                              type="button"
                              onClick={() => insertRow(model.rows.length)}
                              aria-label={t('designer.properties.tagTable.addRow')}
                              title={t('designer.properties.tagTable.addRow')}
                              className="flex h-full w-full cursor-pointer items-center justify-center text-slate-400 transition-colors hover:bg-primary/10 hover:text-primary"
                            >
                              <Plus size={14} aria-hidden="true" />
                            </button>
                          </td>
                          {canAddColumn && (
                            <td
                              className="border bg-slate-50"
                              style={{ borderColor: gridLinesColor }}
                              aria-hidden="true"
                            />
                          )}
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {menu && (
                  <TableGridContextMenu
                    menu={menu}
                    rowCount={model.rows.length}
                    columnCount={model.columns.length}
                    canAddRow={canAddRow}
                    canAddColumn={canAddColumn}
                    bound={Boolean(
                      menu.row >= 0 &&
                      model.rows[menu.row] &&
                      model.columns[menu.column] &&
                      bindingIndex.has(cellBindingProperty(model.rows[menu.row].id, model.columns[menu.column].id)),
                    )}
                    hasCustomWidth={model.columns[menu.column]?.width !== undefined}
                    hasCellColors={menuHasColors(menu)}
                    onAction={(action) => {
                      setMenu(undefined)
                      action()
                    }}
                    actions={{
                      insertRowAbove: () => insertRow(menu.row),
                      insertRowBelow: () => insertRow(menu.row + 1),
                      moveRowUp: () => moveRowAt(menu.row, -1),
                      moveRowDown: () => moveRowAt(menu.row, 1),
                      removeRow: () => removeRowAt(menu.row),
                      insertColumnLeft: () => insertColumn(menu.column),
                      insertColumnRight: () => insertColumn(menu.column + 1),
                      moveColumnLeft: () => moveColumnAt(menu.column, -1),
                      moveColumnRight: () => moveColumnAt(menu.column, 1),
                      removeColumn: () => removeColumnAt(menu.column),
                      autoWidth: () => setColumnWidth(model.columns[menu.column].id, undefined),
                      unbind: () => {
                        const rowId = model.rows[menu.row]?.id
                        const columnId = model.columns[menu.column]?.id
                        if (rowId && columnId) setBindings((current) => unbindCell(current, rowId, columnId))
                      },
                      resetColors: () => {
                        const key = menuCellKey(menu)
                        if (key)
                          setCellStyles(
                            withTableCellStyle({ ...viewConfig, cellStyles }, key, {
                              color: undefined,
                              background: undefined,
                            }),
                          )
                      },
                    }}
                  />
                )}
              </div>
              {pasteNotice && (
                <p role="alert" className="text-xs text-destructive">
                  {t('designer.tableGrid.pasteLimit')}
                </p>
              )}
            </section>

            <aside className="min-h-0 space-y-4 overflow-y-auto border-t border-border bg-card p-4 lg:border-l lg:border-t-0">
              <section
                className="space-y-2 rounded-xl border border-border p-3"
                aria-label={t('designer.tableGrid.tagsSection')}
              >
                <h3 className={sectionTitle}>{t('designer.tableGrid.tagsSection')}</h3>
                {!tagsRequested ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    disabled={!projectId}
                    onClick={() => setTagsRequested(true)}
                  >
                    <Download size={13} aria-hidden="true" /> {t('designer.tableGrid.loadTags')}
                  </Button>
                ) : (
                  <>
                    <Input
                      value={tagSearch}
                      onChange={(event) => setTagSearch(event.target.value)}
                      placeholder={t('designer.tableGrid.searchTags')}
                      aria-label={t('designer.tableGrid.searchTags')}
                      startIcon={<Search size={12} />}
                      className="h-8 text-xs"
                    />
                    {tagsQuery.isLoading ? (
                      <p role="status" className="text-xs text-muted-foreground">
                        {t('designer.tableGrid.loadingTags')}
                      </p>
                    ) : tagsQuery.isError ? (
                      <p role="alert" className="text-xs text-destructive">
                        {t('designer.tableGrid.loadTagsError')}
                      </p>
                    ) : (
                      <ul
                        aria-label={t('designer.tableGrid.tagsSection')}
                        className="max-h-60 space-y-0.5 overflow-y-auto rounded-lg border border-border p-1"
                      >
                        {visibleTags.map((tag) => (
                          <li key={tag.id}>
                            <button
                              type="button"
                              draggable
                              onDragStart={(event) => {
                                event.dataTransfer.setData(TAG_DRAG_MIME, tag.id)
                                event.dataTransfer.effectAllowed = 'copy'
                              }}
                              onClick={() => {
                                if (focusedRow)
                                  setBindings((current) =>
                                    bindCell(current, widget.id, focusedRow.id, focusedColumn!.id, tag.id),
                                  )
                              }}
                              title={t('designer.tableGrid.tagItemHint')}
                              className="flex w-full cursor-grab items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-muted active:cursor-grabbing"
                            >
                              <GripVertical size={11} aria-hidden="true" className="shrink-0 text-muted-foreground" />
                              <span className="min-w-0 flex-1 truncate font-mono">{tag.name}</span>
                              {tag.unit && (
                                <span className="shrink-0 text-[10px] text-muted-foreground">{tag.unit}</span>
                              )}
                            </button>
                          </li>
                        ))}
                        {visibleTags.length === 0 && (
                          <li className="px-2 py-3 text-center text-xs text-muted-foreground">
                            {t('designer.tableGrid.noTags')}
                          </li>
                        )}
                      </ul>
                    )}
                  </>
                )}
              </section>

              {focusedColumn && (
                <>
                  <section
                    className="space-y-2.5 rounded-xl border border-border p-3"
                    aria-label={t('designer.tableGrid.cellSection')}
                  >
                    <h3 className={sectionTitle} role="status">
                      {focusedRow
                        ? t('designer.tableGrid.cellLabel', { row: focus.row + 1, column: focusedColumn.label })
                        : t('designer.tableCell.headerOf', { column: focusedColumn.label })}
                    </h3>
                    <div className="flex items-end gap-1">
                      <TagPicker
                        key={`${focus.row}:${focus.column}:${focusedBinding?.tagId ?? ''}`}
                        tags={tags}
                        value={focusedBinding?.tagId}
                        label={t('designer.tableGrid.cellTag')}
                        disabled={!focusedRow || !tagsEnabled || tagsQuery.isLoading}
                        className="min-w-0 flex-1"
                        onChange={(tagId) => {
                          if (focusedRow)
                            setBindings((current) =>
                              bindCell(current, widget.id, focusedRow.id, focusedColumn.id, tagId),
                            )
                        }}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={!focusedBinding}
                        onClick={() => {
                          if (focusedRow) setBindings((current) => unbindCell(current, focusedRow.id, focusedColumn.id))
                        }}
                        aria-label={t('designer.tableGrid.unbind')}
                        title={t('designer.tableGrid.unbind')}
                      >
                        <Unlink size={13} />
                      </Button>
                    </div>
                    {focusedKey && (
                      <>
                        <ColorControl
                          label={t('designer.tableGrid.cellTextColor')}
                          value={typeof focusedOverrides.color === 'string' ? focusedOverrides.color : defaultTextColor}
                          onChange={(color) => setCellStyle({ color })}
                        />
                        <ColorControl
                          label={t('designer.tableGrid.cellBackground')}
                          value={
                            typeof focusedOverrides.background === 'string'
                              ? focusedOverrides.background
                              : defaultBackground
                          }
                          onChange={(background) => setCellStyle({ background })}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={focusedOverrides.color === undefined && focusedOverrides.background === undefined}
                          onClick={() => setCellStyle({ color: undefined, background: undefined })}
                        >
                          {t('designer.tableGrid.resetCellColors')}
                        </Button>
                      </>
                    )}
                  </section>

                  <section
                    className="space-y-2.5 rounded-xl border border-border p-3"
                    aria-label={t('designer.tableGrid.columnSection')}
                  >
                    <h3 className={sectionTitle}>{focusedColumn.label || t('designer.tableGrid.columnSection')}</h3>
                    <PropRow label={t('designer.tableCell.columnAlign')}>
                      <div className="w-full">
                        <ColumnAlignStrip
                          hideLabel
                          value={defaultColumnAlign(focusedColumn)}
                          onChange={(align) => {
                            const config = withColumnAlign(
                              draftConfig(),
                              { mode: 'cells', columnId: focusedColumn.id },
                              align,
                              t,
                            )
                            setModel((current) => ({ ...current, columns: tagTableModel(config, t).columns }))
                            setCellStyles(config.cellStyles)
                          }}
                        />
                      </div>
                    </PropRow>
                    <NumberInput
                      label={t('designer.properties.tagTable.columnWidth')}
                      value={focusedColumn.width ?? ''}
                      placeholder={t('designer.inspector.fields.auto')}
                      min={0}
                      max={MAX_COLUMN_WIDTH}
                      unit="px"
                      onValueChange={(width) =>
                        setColumnWidth(focusedColumn.id, width && width >= 16 ? width : undefined)
                      }
                    />
                    <Select
                      value={columnFill(focusedColumn, model.columns)}
                      onValueChange={(fill) => {
                        const config = withColumnFill(draftConfig(), focusedColumn.id, fill as TagTableColumnFill, t)
                        setModel((current) => ({ ...current, columns: tagTableModel(config, t).columns }))
                      }}
                    >
                      <SelectTrigger label={t('designer.properties.tagTable.columnFill')} className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TAG_TABLE_COLUMN_FILLS.map((fill) => (
                          <SelectItem key={fill} value={fill}>
                            {t(`designer.properties.tagTable.fill.${fill}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </section>
                </>
              )}

              <TableStyleFields compact config={viewConfig} onConfigChange={updateConfig} />
            </aside>
          </div>

          <DialogFooter className="gap-2 border-t border-border px-5 py-3">
            <Button type="button" variant="outline" onClick={requestClose}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              onClick={() => {
                onApply(
                  commitTableModel(
                    { ...widget, config: { ...widget.config, ...styleDraft, rowSource: 'cells', cellStyles } },
                    model,
                    bindings,
                  ),
                )
                onClose()
              }}
            >
              {t('designer.tableGrid.apply')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('designer.tableGrid.discardTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('designer.tableGrid.discardDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('designer.tableGrid.keepEditing')}</AlertDialogCancel>
            <AlertDialogAction onClick={onClose}>{t('designer.tableGrid.discard')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
