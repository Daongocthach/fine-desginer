import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  BetweenHorizontalEnd,
  BetweenHorizontalStart,
  BetweenVerticalEnd,
  BetweenVerticalStart,
  Check,
  Columns3,
  Download,
  Eraser,
  GripVertical,
  Keyboard,
  Link2,
  MousePointerClick,
  Paintbrush,
  Plus,
  Redo2,
  RotateCcw,
  Rows3,
  Search,
  Table2,
  Undo2,
  Unlink,
} from 'lucide-react'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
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
import { createDraftHistory, pushDraft, redoDraft, undoDraft } from '../utils/table-grid-history.utils'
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
 * Editor of a status table in one dialog: a spreadsheet of the cells (text or
 * tag per cell, paste from Excel, arrow / Enter / Tab navigation, drag a header
 * edge to size a column) under a toolbar of row / column actions, and a side
 * panel with the selected cell & column, the project's variables and the table
 * style. Edits stay in a draft with its own undo / redo until "Apply".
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

/** Everything the dialog edits; one undo step restores all of it. */
interface Draft {
  model: TagTableModel
  bindings: WidgetBinding[]
  cellStyles: WidgetConfig['cellStyles']
  /** Table-level settings edited in the dialog (title, paging, header, lines...). */
  styleDraft: WidgetConfig
}

type Update<T> = T | ((current: T) => T)
function resolveUpdate<T>(update: Update<T>, current: T): T {
  return typeof update === 'function' ? (update as (value: T) => T)(current) : update
}

type SidePanel = 'cell' | 'tags' | 'style'

function GridEditorBody({
  widget,
  projectId,
  onApply,
  onClose,
}: Omit<TableGridEditorDialogProps, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const { t } = useTranslation()
  const [initialDraft] = useState<Draft>(() => {
    const stored = tagTableModel(widget.config, t)
    return {
      model: { columns: stored.columns, rows: stored.rows },
      bindings: widget.bindings ?? [],
      cellStyles: widget.config.cellStyles,
      styleDraft: {},
    }
  })
  const [history, setHistory] = useState(() => createDraftHistory(initialDraft))
  const { model, bindings, cellStyles, styleDraft } = history.present
  const initial = useMemo(() => JSON.stringify(initialDraft), [initialDraft])
  const dirty = JSON.stringify(history.present) !== initial
  const canUndo = history.past.length > 0
  const canRedo = history.future.length > 0

  /** Applies an edit to the draft; edits of one `group` in a row merge into one undo step. */
  const updateDraft = (recipe: (draft: Draft) => Draft, group?: string) => {
    setHistory((current) => pushDraft(current, recipe(current.present), group))
  }
  const setModel = (update: Update<TagTableModel>, group?: string) =>
    updateDraft((draft) => {
      const next = resolveUpdate(update, draft.model)
      return next === draft.model ? draft : { ...draft, model: next }
    }, group)
  const setBindings = (update: Update<WidgetBinding[]>) =>
    updateDraft((draft) => {
      const next = resolveUpdate(update, draft.bindings)
      return next === draft.bindings ? draft : { ...draft, bindings: next }
    })
  const setCellStyles = (next: WidgetConfig['cellStyles'], group?: string) =>
    updateDraft((draft) => ({ ...draft, cellStyles: next }), group)
  const updateConfig = (patch: WidgetConfig, group = `style:${Object.keys(patch).join(',')}`) =>
    updateDraft((draft) => ({ ...draft, styleDraft: { ...draft.styleDraft, ...patch } }), group)
  const undo = () => setHistory(undoDraft)
  const redo = () => setHistory(redoDraft)

  const [panel, setPanel] = useState<SidePanel>('cell')
  // The project's variables are loaded on demand (the variables tab), or at once when the table already has tags.
  const [tagsRequested, setTagsRequested] = useState(false)
  const [tagSearch, setTagSearch] = useState('')
  const tagsEnabled = tagsRequested || bindings.some((binding) => parseCellBindingProperty(binding.property))
  const tagsQuery = useProjectTags(projectId, tagsEnabled)
  const allTags = tagsQuery.data ?? NO_TAGS
  const tags = useMemo(() => allTags.filter((tag) => tagBelongsToProject(tag, projectId)), [allTags, projectId])
  const tagById = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags])
  const usedTagIds = useMemo(
    () =>
      new Set(bindings.filter((binding) => parseCellBindingProperty(binding.property)).map((binding) => binding.tagId)),
    [bindings],
  )
  const selectPanel = (next: SidePanel) => {
    setPanel(next)
    if (next === 'tags' && projectId) setTagsRequested(true)
  }

  const [rawFocus, setFocus] = useState<Focus>({ row: model.rows.length ? 0 : -1, column: 0 })
  // Undo / delete can leave the stored focus past the table: clamp it to an existing cell.
  const focus: Focus = {
    row: Math.min(rawFocus.row, model.rows.length - 1),
    column: Math.max(0, Math.min(rawFocus.column, model.columns.length - 1)),
  }
  const [confirmClose, setConfirmClose] = useState(false)
  const [pasteNotice, setPasteNotice] = useState(false)
  const requestClose = () => (dirty ? setConfirmClose(true) : onClose())
  const bindingIndex = cellBindingIndex(bindings)
  const boundCount = model.rows.reduce(
    (sum, row) =>
      sum + model.columns.filter((column) => bindingIndex.has(cellBindingProperty(row.id, column.id))).length,
    0,
  )
  const newColumnLabel = t('designer.properties.tagTable.newColumn')

  const viewConfig = useMemo<WidgetConfig>(() => ({ ...widget.config, ...styleDraft }), [widget.config, styleDraft])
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
  const focusedCellLabel = focusedColumn
    ? focusedRow
      ? t('designer.tableGrid.cellLabel', { row: focus.row + 1, column: focusedColumn.label || focus.column + 1 })
      : t('designer.tableCell.headerOf', { column: focusedColumn.label || focus.column + 1 })
    : ''

  const inputId = (row: number, column: number) => `${widget.id}-grid-${row}-${column}`
  /** Moves the keyboard to a cell; a text cell gets its whole text selected, like a spreadsheet. */
  const focusCell = (row: number, column: number) =>
    window.requestAnimationFrame(() => {
      const element = document.getElementById(inputId(row, column))
      element?.focus()
      if (element instanceof HTMLInputElement) element.select()
    })
  const goTo = (row: number, column: number) => {
    setFocus({ row, column })
    focusCell(row, column)
  }

  const setText = (row: number, column: number, text: string) => {
    const columnId = model.columns[column]?.id
    if (!columnId) return
    setModel(
      (current) =>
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
      `text:${row}:${columnId}`,
    )
  }

  const bindFocused = (tagId: string, advance = false) => {
    if (!focusedRow || !focusedColumn) return
    const { id: rowId } = focusedRow
    const { id: columnId } = focusedColumn
    setBindings((current) => bindCell(current, widget.id, rowId, columnId, tagId))
    // Clicking variables one after another fills a column from top to bottom.
    if (advance && focus.row < model.rows.length - 1) setFocus({ row: focus.row + 1, column: focus.column })
  }

  const unbindAt = (row: number, column: number) => {
    const rowId = model.rows[row]?.id
    const columnId = model.columns[column]?.id
    if (rowId && columnId) setBindings((current) => unbindCell(current, rowId, columnId))
  }

  const clearCell = (row: number, column: number) => {
    const rowId = model.rows[row]?.id
    const columnId = model.columns[column]?.id
    if (rowId && columnId && bindingIndex.has(cellBindingProperty(rowId, columnId))) unbindAt(row, column)
    else setText(row, column, '')
    focusCell(row, column)
  }

  const insertRow = (index: number) => {
    if (model.rows.length >= TAG_TABLE_MAX_ROWS) return
    const column = Math.max(0, Math.min(focus.column, model.columns.length - 1))
    setModel((current) => ({
      ...current,
      rows: [...current.rows.slice(0, index), newTableRow(current), ...current.rows.slice(index)],
    }))
    goTo(index, column)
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
    goTo(-1, index)
  }

  const removeRowAt = (index: number) => {
    if (index < 0 || !model.rows[index]) return
    setModel((current) => ({ ...current, rows: current.rows.filter((_, position) => position !== index) }))
    goTo(Math.min(index, model.rows.length - 2), focus.column)
  }

  const removeColumnAt = (index: number) => {
    if (model.columns.length <= 1) return
    setModel((current) => ({ ...current, columns: current.columns.filter((_, position) => position !== index) }))
    goTo(focus.row, Math.min(index, model.columns.length - 2))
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
    setModel(
      (current) => ({
        ...current,
        columns: current.columns.map((col) => (col.id === columnId ? { ...col, width } : col)),
      }),
      `width:${columnId}`,
    )

  // Colors of the focused cell (its own override, else what the table gives it).
  const focusedKey = focusedColumn
    ? focusedRow
      ? tableCellKey({ kind: 'body', rowId: focusedRow.id, columnId: focusedColumn.id })
      : tableCellKey({ kind: 'header', columnId: focusedColumn.id })
    : undefined
  const focusedOverrides = focusedKey ? tableCellOverrides({ ...viewConfig, cellStyles }, focusedKey) : {}
  const setCellStyle = (patch: WidgetConfig) => {
    if (!focusedKey) return
    setCellStyles(
      withTableCellStyle({ ...viewConfig, cellStyles }, focusedKey, patch),
      `cell-style:${focusedKey}:${Object.keys(patch).join(',')}`,
    )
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
    const target = event.currentTarget
    const input = target instanceof HTMLInputElement ? target : undefined
    const length = input?.value.length ?? 0
    const start = input?.selectionStart ?? 0
    const end = input?.selectionEnd ?? length
    // Arrows leave a text cell at the edge of its text, or when its whole text is selected.
    const atStart = !input || (start === 0 && (end === 0 || end === length))
    const atEnd = !input || (end === length && (start === length || start === 0))
    switch (event.key) {
      case 'Tab': {
        const index = (row + 1) * model.columns.length + column + (event.shiftKey ? -1 : 1)
        if (index < 0 || index >= (model.rows.length + 1) * model.columns.length) return
        event.preventDefault()
        focusCell(Math.floor(index / model.columns.length) - 1, index % model.columns.length)
        return
      }
      case 'Enter': {
        event.preventDefault()
        const next = event.shiftKey ? row - 1 : row + 1
        if (next < -1) return
        if (next >= model.rows.length) {
          // Enter on the last row adds a row, like a spreadsheet.
          if (model.rows.length >= TAG_TABLE_MAX_ROWS) return
          setModel((current) => ({ ...current, rows: [...current.rows, newTableRow(current)] }))
        }
        goTo(next, column)
        return
      }
      case 'ArrowUp':
        if (row <= -1) return
        event.preventDefault()
        goTo(row - 1, column)
        return
      case 'ArrowDown':
        if (row >= model.rows.length - 1) return
        event.preventDefault()
        goTo(row + 1, column)
        return
      case 'ArrowLeft':
        if (!atStart || column <= 0) return
        event.preventDefault()
        goTo(row, column - 1)
        return
      case 'ArrowRight':
        if (!atEnd || column >= model.columns.length - 1) return
        event.preventDefault()
        goTo(row, column + 1)
        return
      case 'Delete':
      case 'Backspace':
        // A tag cell is a button: Delete unbinds it.
        if (input || row < 0) return
        event.preventDefault()
        clearCell(row, column)
        return
    }
  }

  const apply = () => {
    onApply(
      commitTableModel(
        { ...widget, config: { ...widget.config, ...styleDraft, rowSource: 'cells', cellStyles } },
        model,
        bindings,
      ),
    )
    onClose()
  }

  /** Dialog-wide shortcuts: undo / redo of the draft and apply. */
  const handleShortcut = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return
    // Ignore keys typed in portals opened from the dialog (tag picker, selects).
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return
    const key = event.key.toLowerCase()
    if (key === 'z') {
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
    } else if (key === 'y') {
      event.preventDefault()
      redo()
    } else if (key === 'enter' || key === 's') {
      event.preventDefault()
      apply()
    }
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
  const sectionTitle = 'text-2xs font-semibold uppercase tracking-wider text-muted-foreground'
  const panelCard = 'space-y-2.5 rounded-lg border border-border bg-background/60 p-3'
  const tabClass =
    'h-full w-full gap-1.5 rounded-none border-b-2 border-transparent bg-transparent px-2 text-xs font-medium text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-primary'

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
          onKeyDown={handleShortcut}
          onOpenAutoFocus={(event) => {
            // Start in the selected cell, ready to type, rather than on the first toolbar button.
            event.preventDefault()
            focusCell(focus.row, focus.column)
          }}
          className="flex h-[90vh] w-[min(1280px,96vw)] max-w-none flex-col gap-0 overflow-hidden p-0"
        >
          <DialogHeader className="flex-row items-center gap-3 space-y-0 border-b border-border px-5 py-3 pr-14">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
            >
              <Table2 size={16} />
            </span>
            <DialogTitle className="min-w-0 flex-1 truncate text-base">{t('designer.tableGrid.title')}</DialogTitle>
            {dirty && (
              <span className="shrink-0 rounded-full bg-warning/15 px-2.5 py-0.5 text-2xs font-medium text-warning">
                {t('designer.tableGrid.unsaved')}
              </span>
            )}
          </DialogHeader>

          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px]">
            <section className="flex min-h-0 min-w-0 flex-col gap-2.5 bg-muted/40 p-4">
              <div
                role="toolbar"
                aria-label={t('designer.tableGrid.toolbar')}
                className="flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-card px-1.5 py-1 shadow-sm"
              >
                <ToolButton label={t('designer.tableGrid.undo')} disabled={!canUndo} onClick={undo}>
                  <Undo2 size={14} />
                </ToolButton>
                <ToolButton label={t('designer.tableGrid.redo')} disabled={!canRedo} onClick={redo}>
                  <Redo2 size={14} />
                </ToolButton>
                <ToolbarDivider />
                <ToolButton
                  label={t('designer.tableGrid.insertRowAbove')}
                  disabled={!canAddRow}
                  onClick={() => insertRow(Math.max(0, focus.row))}
                >
                  <BetweenHorizontalStart size={14} />
                </ToolButton>
                <ToolButton
                  label={t('designer.tableGrid.insertRowBelow')}
                  disabled={!canAddRow}
                  onClick={() => insertRow(focus.row + 1)}
                >
                  <BetweenHorizontalEnd size={14} />
                </ToolButton>
                <ToolButton
                  label={t('designer.tableGrid.removeRow')}
                  danger
                  disabled={!focusedRow}
                  onClick={() => removeRowAt(focus.row)}
                >
                  <Rows3 size={14} />
                </ToolButton>
                <ToolbarDivider />
                <ToolButton
                  label={t('designer.tableGrid.insertColumnLeft')}
                  disabled={!canAddColumn}
                  onClick={() => insertColumn(focus.column)}
                >
                  <BetweenVerticalStart size={14} />
                </ToolButton>
                <ToolButton
                  label={t('designer.tableGrid.insertColumnRight')}
                  disabled={!canAddColumn}
                  onClick={() => insertColumn(focus.column + 1)}
                >
                  <BetweenVerticalEnd size={14} />
                </ToolButton>
                <ToolButton
                  label={t('designer.tableGrid.removeColumn')}
                  danger
                  disabled={model.columns.length <= 1}
                  onClick={() => removeColumnAt(focus.column)}
                >
                  <Columns3 size={14} />
                </ToolButton>
                <ToolbarDivider />
                <ToolButton
                  label={t('designer.tableGrid.clearCell')}
                  disabled={!focusedColumn}
                  onClick={() => clearCell(focus.row, focus.column)}
                >
                  <Eraser size={14} />
                </ToolButton>
                <div className="ml-auto flex items-center gap-2 pl-2 pr-1 text-2xs text-muted-foreground">
                  <span className="whitespace-nowrap">
                    {t('designer.tableGrid.stats', { rows: model.rows.length, columns: model.columns.length })}
                  </span>
                  {boundCount > 0 && (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                      <Link2 size={11} aria-hidden="true" />
                      {t('designer.tableGrid.boundCount', { count: boundCount })}
                    </span>
                  )}
                </div>
              </div>

              <div ref={gridFrameRef} className="relative min-h-0 flex-1">
                <div className="h-full overflow-auto rounded-lg border border-border bg-hmi-surface shadow-inner">
                  <table
                    className="border-collapse text-hmi-text-secondary"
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
                          className="relative border border-hmi-border-subtle bg-hmi-surface-muted text-3xs font-medium text-hmi-neutral"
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
                          const columnFocused = focus.column === columnIndex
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
                                focus.row === -1 && columnFocused && 'outline-2 -outline-offset-2 outline-primary',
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
                                  columnFocused && 'bg-primary/50',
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
                            <Button
                              type="button"
                              variant={null}
                              size={null}
                              onClick={() => insertColumn(model.columns.length)}
                              aria-label={t('designer.tableGrid.addColumn')}
                              title={t('designer.tableGrid.addColumn')}
                              className="h-full w-full rounded-none opacity-50 transition-opacity hover:bg-primary/10 hover:text-primary hover:opacity-100"
                              style={{ color: headerColor }}
                            >
                              <Plus size={14} aria-hidden="true" />
                            </Button>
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
                              'relative cursor-grab touch-none select-none border bg-hmi-surface-muted text-center text-3xs font-medium text-hmi-neutral transition-colors hover:bg-hmi-border-subtle/70 active:cursor-grabbing',
                              focus.row === rowIndex && 'bg-primary/15 font-semibold text-primary hover:bg-primary/20',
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
                                className={cn(
                                  'border p-0 transition-colors [&:has([data-tag-drop]:hover)]:bg-primary/5',
                                  selected && 'outline-2 -outline-offset-2 outline-primary',
                                )}
                                style={{
                                  borderColor: gridLinesColor,
                                  background: typeof override.background === 'string' ? override.background : undefined,
                                  color: typeof override.color === 'string' ? override.color : undefined,
                                }}
                              >
                                {binding?.tagId ? (
                                  <Button
                                    id={inputId(rowIndex, columnIndex)}
                                    type="button"
                                    variant={null}
                                    size={null}
                                    onFocus={() => setFocus({ row: rowIndex, column: columnIndex })}
                                    onClick={() => setFocus({ row: rowIndex, column: columnIndex })}
                                    onKeyDown={(event) => handleKeyDown(event, rowIndex, columnIndex)}
                                    onPaste={(event) => handlePaste(event, rowIndex, columnIndex)}
                                    aria-label={`${label}: ${tag?.name ?? binding.tagId}`}
                                    className="h-full w-full min-w-0 justify-start rounded-none px-1.5 text-left font-normal outline-none focus:bg-primary/5 focus-visible:ring-0 focus-visible:ring-offset-0"
                                  >
                                    <span className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md border border-primary/25 bg-primary/10 px-1.5 py-0.5 font-mono text-[0.88em] font-medium leading-tight text-primary">
                                      <Link2 size={11} aria-hidden="true" className="shrink-0" />
                                      <span className="truncate">{tag?.name ?? binding.tagId}</span>
                                    </span>
                                  </Button>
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
                              className="border bg-hmi-surface-muted/50"
                              style={{ borderColor: gridLinesColor }}
                              aria-hidden="true"
                            />
                          )}
                        </tr>
                      ))}
                      {canAddRow && (
                        <tr style={{ height: Math.max(layout.rowHeight, 30) }}>
                          <th
                            scope="row"
                            className="border bg-hmi-surface-muted"
                            style={{ borderColor: gridLinesColor }}
                            aria-hidden="true"
                          />
                          <td
                            colSpan={model.columns.length}
                            className="border bg-hmi-surface-muted/50 p-0"
                            style={{ borderColor: gridLinesColor }}
                          >
                            <Button
                              type="button"
                              variant={null}
                              size={null}
                              onClick={() => insertRow(model.rows.length)}
                              aria-label={t('designer.properties.tagTable.addRow')}
                              title={t('designer.properties.tagTable.addRow')}
                              className="h-full w-full justify-start gap-1.5 rounded-none px-3 text-xs font-medium text-hmi-neutral transition-colors hover:bg-primary/10 hover:text-primary"
                            >
                              <Plus size={14} aria-hidden="true" />
                              <span aria-hidden="true">{t('designer.properties.tagTable.addRow')}</span>
                              {model.rows.length === 0 && (
                                <span aria-hidden="true" className="font-normal text-hmi-neutral">
                                  · {t('designer.tableGrid.emptyRows')}
                                </span>
                              )}
                            </Button>
                          </td>
                          {canAddColumn && (
                            <td
                              className="border bg-hmi-surface-muted/50"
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
                      unbind: () => unbindAt(menu.row, menu.column),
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
              <p className="flex items-start gap-1.5 text-2xs leading-snug text-muted-foreground">
                <Keyboard size={13} aria-hidden="true" className="mt-px shrink-0" />
                <span>{t('designer.tableGrid.shortcuts')}</span>
              </p>
            </section>

            <aside className="flex min-h-0 flex-col border-t border-border bg-card lg:border-l lg:border-t-0">
              <Tabs value={panel} onValueChange={(value) => selectPanel(value as SidePanel)} className="min-h-0 flex-1">
                <div className="flex h-11 shrink-0 items-center border-b border-border">
                  <TabsList aria-label={t('designer.tableGrid.title')} className="grid h-full w-full grid-cols-3">
                    <TabsTrigger value="cell" className={tabClass}>
                      <MousePointerClick size={13} aria-hidden="true" />
                      {t('designer.tableGrid.cellTab')}
                    </TabsTrigger>
                    <TabsTrigger value="tags" className={tabClass}>
                      <Link2 size={13} aria-hidden="true" />
                      {t('designer.tableGrid.tagsSection')}
                    </TabsTrigger>
                    <TabsTrigger value="style" className={tabClass}>
                      <Paintbrush size={13} aria-hidden="true" />
                      {t('designer.tableGrid.styleTab')}
                    </TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="cell" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                  {focusedColumn && (
                    <>
                      <section className={panelCard} aria-label={t('designer.tableGrid.cellSection')}>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className={sectionTitle}>{t('designer.tableGrid.cellSection')}</h3>
                          <span
                            role="status"
                            className="min-w-0 truncate rounded-md bg-primary/10 px-2 py-0.5 text-2xs font-medium text-primary"
                          >
                            {focusedCellLabel}
                          </span>
                        </div>
                        {focusedRow ? (
                          tagsEnabled ? (
                            <div className="flex items-end gap-1">
                              <TagPicker
                                key={`${focus.row}:${focus.column}:${focusedBinding?.tagId ?? ''}`}
                                tags={tags}
                                value={focusedBinding?.tagId}
                                label={t('designer.tableGrid.cellTag')}
                                disabled={tagsQuery.isLoading}
                                className="min-w-0 flex-1"
                                onChange={(tagId) => bindFocused(tagId)}
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                disabled={!focusedBinding}
                                onClick={() => unbindAt(focus.row, focus.column)}
                                aria-label={t('designer.tableGrid.unbind')}
                                title={t('designer.tableGrid.unbind')}
                              >
                                <Unlink size={13} />
                              </Button>
                            </div>
                          ) : (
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
                          )
                        ) : (
                          <p className="text-xs text-muted-foreground">{t('designer.tableGrid.headerNoTag')}</p>
                        )}
                        {focusedKey && (
                          <>
                            <ColorControl
                              label={t('designer.tableGrid.cellTextColor')}
                              value={
                                typeof focusedOverrides.color === 'string' ? focusedOverrides.color : defaultTextColor
                              }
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
                              className="w-full gap-1.5"
                              disabled={
                                focusedOverrides.color === undefined && focusedOverrides.background === undefined
                              }
                              onClick={() => setCellStyle({ color: undefined, background: undefined })}
                            >
                              <RotateCcw size={12} aria-hidden="true" />
                              {t('designer.tableGrid.resetCellColors')}
                            </Button>
                          </>
                        )}
                      </section>

                      <section className={panelCard} aria-label={t('designer.tableGrid.columnSection')}>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className={sectionTitle}>{t('designer.tableGrid.columnSection')}</h3>
                          <span className="min-w-0 truncate rounded-md bg-muted px-2 py-0.5 text-2xs font-medium">
                            {focusedColumn.label || focus.column + 1}
                          </span>
                        </div>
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
                                updateDraft((draft) => ({
                                  ...draft,
                                  model: { ...draft.model, columns: tagTableModel(config, t).columns },
                                  cellStyles: config.cellStyles,
                                }))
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
                            const config = withColumnFill(
                              draftConfig(),
                              focusedColumn.id,
                              fill as TagTableColumnFill,
                              t,
                            )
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
                </TabsContent>

                <TabsContent value="tags" className="flex min-h-0 flex-1 flex-col gap-2.5 p-4">
                  {!projectId ? (
                    <p className="text-xs text-muted-foreground">{t('designer.tableGrid.noProjectTags')}</p>
                  ) : (
                    <>
                      <p
                        role="status"
                        className={cn(
                          'rounded-lg border px-2.5 py-2 text-xs',
                          focusedRow
                            ? 'border-primary/30 bg-primary/5 font-medium text-primary'
                            : 'border-dashed border-border text-muted-foreground',
                        )}
                      >
                        {focusedRow
                          ? t('designer.tableGrid.bindTarget', { cell: focusedCellLabel })
                          : t('designer.tableGrid.bindNeedsCell')}
                      </p>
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
                          className="min-h-0 flex-1 space-y-0.5 overflow-y-auto rounded-lg border border-border p-1"
                        >
                          {visibleTags.map((tag) => {
                            const current = focusedBinding?.tagId === tag.id
                            const used = usedTagIds.has(tag.id)
                            return (
                              <li key={tag.id}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  draggable
                                  onDragStart={(event) => {
                                    event.dataTransfer.setData(TAG_DRAG_MIME, tag.id)
                                    event.dataTransfer.effectAllowed = 'copy'
                                  }}
                                  onClick={() => bindFocused(tag.id, true)}
                                  title={t('designer.tableGrid.tagItemHint')}
                                  className={cn(
                                    'h-auto w-full cursor-grab justify-start gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-normal transition-colors hover:bg-muted active:scale-100 active:cursor-grabbing',
                                    current && 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary',
                                  )}
                                >
                                  <GripVertical
                                    size={11}
                                    aria-hidden="true"
                                    className="shrink-0 text-muted-foreground"
                                  />
                                  <span className="min-w-0 flex-1 truncate font-mono">{tag.name}</span>
                                  {tag.unit && (
                                    <span className="shrink-0 text-3xs text-muted-foreground">{tag.unit}</span>
                                  )}
                                  {used && (
                                    <Link2
                                      size={11}
                                      role="img"
                                      aria-label={t('designer.tableGrid.tagUsed')}
                                      className="shrink-0 text-primary"
                                    />
                                  )}
                                </Button>
                              </li>
                            )
                          })}
                          {visibleTags.length === 0 && (
                            <li className="px-2 py-3 text-center text-xs text-muted-foreground">
                              {t('designer.tableGrid.noTags')}
                            </li>
                          )}
                        </ul>
                      )}
                      <p className="text-2xs leading-snug text-muted-foreground">
                        {t('designer.tableGrid.tagItemHint')}
                      </p>
                    </>
                  )}
                </TabsContent>

                <TabsContent value="style" className="min-h-0 flex-1 overflow-y-auto p-4">
                  <TableStyleFields compact config={viewConfig} onConfigChange={(patch) => updateConfig(patch)} />
                </TabsContent>
              </Tabs>
            </aside>
          </div>

          <DialogFooter className="items-center gap-2 border-t border-border px-5 py-3">
            <Button type="button" variant="outline" onClick={requestClose}>
              {t('common.cancel')}
            </Button>
            <Button type="button" onClick={apply} title="Ctrl+Enter">
              <Check size={14} aria-hidden="true" />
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

function ToolButton({
  label,
  danger,
  disabled,
  onClick,
  children,
}: {
  label: string
  danger?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'text-muted-foreground hover:text-foreground',
        danger && 'hover:bg-destructive/10 hover:text-destructive',
      )}
    >
      {children}
    </Button>
  )
}

function ToolbarDivider() {
  return <span aria-hidden="true" className="mx-1 h-4 w-px bg-border" />
}
