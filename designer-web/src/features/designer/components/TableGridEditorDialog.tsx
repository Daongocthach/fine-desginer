import { useMemo, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Columns3, Link2, Plus, Rows3, Trash2, Unlink } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { useProjectTags } from '@/features/tags/hooks'
import type { DesignerTag, DesignerWidget, WidgetBinding, WidgetPatch } from '@/features/widgets/types'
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
  bindCell,
  cellBindingIndex,
  cellBindingProperty,
  TAG_TABLE_MAX_COLUMNS,
  TAG_TABLE_MAX_ROWS,
  tagTableModel,
  unbindCell,
  type TagTableModel,
} from '@/features/widgets/utils/tag-table.utils'
import { cn } from '@/utils/cn'
import { TagPicker } from './TagPicker'

const NO_TAGS: DesignerTag[] = []

interface TableGridEditorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  widget: DesignerWidget
  projectId?: string
  /** Applies the edited table as one widget patch (one undo step). */
  onApply: (patch: WidgetPatch) => void
}

/**
 * Spreadsheet-like editor of a hand-made table: every header and cell is an
 * input, a range copied from Excel can be pasted into any cell, and the
 * focused cell can be bound to a tag. Edits stay in a draft until "Apply".
 */
export function TableGridEditorDialog({ open, onOpenChange, ...props }: TableGridEditorDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[min(1100px,95vw)] max-w-none flex-col gap-3">
        {open && <GridEditorBody {...props} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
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
  const tagsQuery = useProjectTags(projectId)
  const allTags = tagsQuery.data ?? NO_TAGS
  const tags = useMemo(() => allTags.filter((tag) => tagBelongsToProject(tag, projectId)), [allTags, projectId])
  const tagById = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags])
  const [model, setModel] = useState<TagTableModel>(() => {
    const stored = tagTableModel(widget.config, t)
    return { columns: stored.columns, rows: stored.rows }
  })
  const [bindings, setBindings] = useState<WidgetBinding[]>(() => widget.bindings ?? [])
  const [focus, setFocus] = useState<Focus>({ row: model.rows.length ? 0 : -1, column: 0 })
  const bindingIndex = cellBindingIndex(bindings)
  const newColumnLabel = t('designer.properties.tagTable.newColumn')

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

  const addRow = () => {
    if (model.rows.length >= TAG_TABLE_MAX_ROWS) return
    setModel((current) => ({ ...current, rows: [...current.rows, newTableRow(current)] }))
    setFocus({ row: model.rows.length, column: focus.column })
    focusCell(model.rows.length, focus.column)
  }

  const addColumn = () => {
    if (model.columns.length >= TAG_TABLE_MAX_COLUMNS) return
    setModel((current) => ({ ...current, columns: [...current.columns, newTableColumn(current, newColumnLabel)] }))
    focusCell(-1, model.columns.length)
  }

  const removeRow = () => {
    if (!focusedRow) return
    setModel((current) => ({ ...current, rows: current.rows.filter((row) => row.id !== focusedRow.id) }))
    setFocus({ row: Math.min(focus.row, model.rows.length - 2), column: focus.column })
  }

  const removeColumn = () => {
    if (!focusedColumn || model.columns.length <= 1) return
    setModel((current) => ({ ...current, columns: current.columns.filter((column) => column.id !== focusedColumn.id) }))
    setFocus({ row: focus.row, column: Math.min(focus.column, model.columns.length - 2) })
  }

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>, row: number, column: number) => {
    const text = event.clipboardData.getData('text/plain')
    if (!isMultiCellPaste(text)) return
    event.preventDefault()
    setModel((current) => pasteTableGrid(current, row, column, parseClipboardGrid(text), newColumnLabel))
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>, row: number, column: number) => {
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

  const cellInputClass =
    'h-8 w-full min-w-24 rounded-md border border-transparent bg-transparent px-2 text-xs text-foreground outline-none transition-colors hover:border-border focus:border-primary focus:bg-field focus:ring-2 focus:ring-primary/20'

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-base">{t('designer.tableGrid.title')}</DialogTitle>
        <DialogDescription>{t('designer.tableGrid.description')}</DialogDescription>
      </DialogHeader>

      <div role="toolbar" aria-label={t('designer.tableGrid.toolbar')} className="flex flex-wrap items-end gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addRow}
          disabled={model.rows.length >= TAG_TABLE_MAX_ROWS}
        >
          <Rows3 size={13} aria-hidden="true" /> {t('designer.properties.tagTable.addRow')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addColumn}
          disabled={model.columns.length >= TAG_TABLE_MAX_COLUMNS}
        >
          <Columns3 size={13} aria-hidden="true" /> {t('designer.tableGrid.addColumn')}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={removeRow} disabled={!focusedRow}>
          <Trash2 size={13} aria-hidden="true" /> {t('designer.tableGrid.removeRow')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={removeColumn}
          disabled={!focusedColumn || model.columns.length <= 1}
        >
          <Trash2 size={13} aria-hidden="true" /> {t('designer.tableGrid.removeColumn')}
        </Button>
        <div className="ml-auto flex min-w-64 items-end gap-1">
          <TagPicker
            key={`${focus.row}:${focus.column}:${focusedBinding?.tagId ?? ''}`}
            tags={tags}
            value={focusedBinding?.tagId}
            label={t('designer.tableGrid.cellTag')}
            disabled={!focusedRow || !focusedColumn || tagsQuery.isLoading}
            className="min-w-0 flex-1"
            onChange={(tagId) => {
              if (focusedRow && focusedColumn)
                setBindings((current) => bindCell(current, widget.id, focusedRow.id, focusedColumn.id, tagId))
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={!focusedBinding}
            onClick={() => {
              if (focusedRow && focusedColumn)
                setBindings((current) => unbindCell(current, focusedRow.id, focusedColumn.id))
            }}
            aria-label={t('designer.tableGrid.unbind')}
            title={t('designer.tableGrid.unbind')}
          >
            <Unlink size={13} />
          </Button>
        </div>
      </div>

      <div className="min-h-48 flex-1 overflow-auto rounded-xl border border-border">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-muted">
            <tr>
              <th
                scope="col"
                className="w-10 border-b border-border px-2 text-[10px] font-medium text-muted-foreground"
              >
                #
              </th>
              {model.columns.map((column, columnIndex) => (
                <th
                  key={column.id}
                  scope="col"
                  className={cn(
                    'border-b border-l border-border p-0.5 font-semibold',
                    focus.column === columnIndex && 'bg-primary/5',
                  )}
                >
                  <input
                    id={inputId(-1, columnIndex)}
                    value={column.label}
                    aria-label={t('designer.properties.tagTable.columnName', { index: columnIndex + 1 })}
                    onFocus={() => setFocus({ row: -1, column: columnIndex })}
                    onChange={(event) => setText(-1, columnIndex, event.target.value)}
                    onPaste={(event) => handlePaste(event, -1, columnIndex)}
                    onKeyDown={(event) => handleKeyDown(event, -1, columnIndex)}
                    className={cn(cellInputClass, 'font-semibold')}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {model.rows.map((row, rowIndex) => (
              <tr key={row.id} className={cn(focus.row === rowIndex && 'bg-primary/5')}>
                <th
                  scope="row"
                  className="border-b border-border px-2 text-center text-[10px] font-medium text-muted-foreground"
                >
                  {rowIndex + 1}
                </th>
                {model.columns.map((column, columnIndex) => {
                  const binding = bindingIndex.get(cellBindingProperty(row.id, column.id))
                  const tag = binding?.tagId ? tagById.get(binding.tagId) : undefined
                  const label = t('designer.tableGrid.cellLabel', {
                    row: rowIndex + 1,
                    column: column.label || columnIndex + 1,
                  })
                  return (
                    <td key={column.id} className="border-b border-l border-border p-0.5">
                      {binding?.tagId ? (
                        <Button
                          id={inputId(rowIndex, columnIndex)}
                          type="button"
                          variant="ghost"
                          size="xs"
                          onFocus={() => setFocus({ row: rowIndex, column: columnIndex })}
                          onClick={() => setFocus({ row: rowIndex, column: columnIndex })}
                          aria-label={`${label}: ${tag?.name ?? binding.tagId}`}
                          className="h-8 w-full min-w-24 justify-start gap-1 rounded-md px-2 font-mono text-[11px] font-medium text-primary"
                        >
                          <Link2 size={11} aria-hidden="true" className="shrink-0" />
                          <span className="truncate">{tag?.name ?? binding.tagId}</span>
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
                          className={cellInputClass}
                        />
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {model.rows.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-8 text-xs text-muted-foreground">
            {t('designer.properties.tagTable.emptyRows')}
            <Button type="button" variant="outline" size="sm" onClick={addRow}>
              <Plus size={13} aria-hidden="true" /> {t('designer.properties.tagTable.addRow')}
            </Button>
          </div>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground">
        {t('designer.tableGrid.hint', { rows: TAG_TABLE_MAX_ROWS, columns: TAG_TABLE_MAX_COLUMNS })}
      </p>

      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          type="button"
          onClick={() => {
            onApply(commitTableModel(widget, model, bindings))
            onClose()
          }}
        >
          {t('designer.tableGrid.apply')}
        </Button>
      </DialogFooter>
    </>
  )
}
