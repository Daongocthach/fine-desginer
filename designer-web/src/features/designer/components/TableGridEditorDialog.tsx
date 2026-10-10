import { useMemo, useState, type ClipboardEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Columns3, Link2, Plus, Rows3, Trash2, Unlink } from 'lucide-react'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { TableStyleFields } from './inspector/TableStyleFields'
import { ColumnAlignStrip } from './inspector/TableColumnSections'
import { TagListSourceEditor } from './TagListSourceEditor'
import { TagMultiSelectDialog } from './TagMultiSelectDialog'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { useProjectTags } from '@/features/tags/hooks'
import type { DesignerTag, DesignerWidget, WidgetBinding, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import {
  addTableRowsFromTags,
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
  columnFill,
  defaultColumnAlign,
  moveItem,
  tagTableModel,
  tagTableRowSource,
  unbindCell,
  withColumnAlign,
  withColumnFill,
  type TagTableColumnFill,
  type TagTableModel,
  type TagTableRowSource,
} from '@/features/widgets/utils/tag-table.utils'
import { cn } from '@/utils/cn'
import { TagPicker } from './TagPicker'

const NO_TAGS: DesignerTag[] = []
/** Narrowest column the drag handle can produce (the stored minimum is 16px). */
const MIN_COLUMN_WIDTH = 40
const MAX_COLUMN_WIDTH = 2000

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
  const [cellStyles, setCellStyles] = useState(widget.config.cellStyles)
  // Table-level settings edited in the dialog (title, paging, header, lines, row source...).
  const [styleDraft, setStyleDraft] = useState<WidgetConfig>({})
  const [tab, setTab] = useState('content')
  const [initial] = useState(() => JSON.stringify({ model, bindings, cellStyles, styleDraft }))
  const dirty = JSON.stringify({ model, bindings, cellStyles, styleDraft }) !== initial
  const [confirmClose, setConfirmClose] = useState(false)
  const [pickingTags, setPickingTags] = useState(false)
  const [pasteNotice, setPasteNotice] = useState(false)
  const requestClose = () => (dirty ? setConfirmClose(true) : onClose())
  const bindingIndex = cellBindingIndex(bindings)
  const newColumnLabel = t('designer.properties.tagTable.newColumn')

  const viewConfig = useMemo<WidgetConfig>(() => ({ ...widget.config, ...styleDraft }), [widget.config, styleDraft])
  const viewWidget = useMemo<DesignerWidget>(() => ({ ...widget, config: viewConfig }), [widget, viewConfig])
  const updateConfig = (patch: WidgetConfig) => setStyleDraft((current) => ({ ...current, ...patch }))
  const rowSource = tagTableRowSource(viewConfig)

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
    setFocus({ row: -1, column: model.columns.length })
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

  const moveRow = (offset: -1 | 1) => {
    if (!focusedRow) return
    setModel((current) => ({ ...current, rows: moveItem(current.rows, focus.row, offset) }))
    setFocus({ row: focus.row + offset, column: focus.column })
  }

  const moveColumn = (offset: -1 | 1) => {
    if (!focusedColumn) return
    setModel((current) => ({ ...current, columns: moveItem(current.columns, focus.column, offset) }))
    setFocus({ row: focus.row, column: focus.column + offset })
  }

  const setColumnWidth = (columnId: string, width: number | undefined) =>
    setModel((current) => ({
      ...current,
      columns: current.columns.map((col) => (col.id === columnId ? { ...col, width } : col)),
    }))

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
    'h-8 w-full min-w-0 rounded-md border border-transparent bg-transparent px-2 text-xs text-foreground outline-none transition-colors hover:border-border focus:border-primary focus:bg-field focus:ring-2 focus:ring-primary/20'

  const iconButton = (label: string, icon: ReactNode, onClick: () => void, disabled: boolean) => (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
    >
      {icon}
    </Button>
  )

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
          className="flex max-h-[90vh] w-[min(1100px,95vw)] max-w-none flex-col gap-3 overflow-y-auto"
        >
          <DialogHeader>
            <DialogTitle className="text-base">{t('designer.tableGrid.title')}</DialogTitle>
          </DialogHeader>

          <Tabs value={tab} onValueChange={setTab} className="min-h-0 flex-1 gap-3">
            <TabsList className="gap-1 border-b border-border">
              <TabsTrigger
                value="content"
                className="rounded-t-lg px-3 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary"
              >
                {t('designer.tableGrid.contentTab')}
              </TabsTrigger>
              <TabsTrigger
                value="style"
                className="rounded-t-lg px-3 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary"
              >
                {t('designer.tableGrid.styleTab')}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="content" className="flex min-h-0 flex-col gap-3">
              <Select
                value={rowSource}
                onValueChange={(value) => updateConfig({ rowSource: value as TagTableRowSource })}
              >
                <SelectTrigger
                  label={t('designer.properties.tagTable.rowSource')}
                  containerClassName="max-w-sm"
                  className="h-8 text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cells">{t('designer.properties.tagTable.rowSourceCells')}</SelectItem>
                  <SelectItem value="tags">{t('designer.properties.tagTable.rowSourceTags')}</SelectItem>
                </SelectContent>
              </Select>

              {rowSource === 'tags' ? (
                <TagListSourceEditor widget={viewWidget} projectId={projectId} onConfigChange={updateConfig} />
              ) : (
                <>
                  <div
                    role="toolbar"
                    aria-label={t('designer.tableGrid.toolbar')}
                    className="flex flex-wrap items-center gap-1.5"
                  >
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
                    {projectId && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={tagsQuery.isLoading || model.rows.length >= TAG_TABLE_MAX_ROWS}
                        onClick={() => setPickingTags(true)}
                      >
                        <Link2 size={13} /> {t('designer.properties.tagTable.addRowsFromTags')}
                      </Button>
                    )}
                    <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
                    {iconButton(
                      t('designer.tableGrid.moveRowUp'),
                      <ArrowUp size={13} />,
                      () => moveRow(-1),
                      !focusedRow || focus.row <= 0,
                    )}
                    {iconButton(
                      t('designer.tableGrid.moveRowDown'),
                      <ArrowDown size={13} />,
                      () => moveRow(1),
                      !focusedRow || focus.row >= model.rows.length - 1,
                    )}
                    {iconButton(
                      t('designer.tableGrid.moveColumnLeft'),
                      <ArrowLeft size={13} />,
                      () => moveColumn(-1),
                      !focusedColumn || focus.column <= 0,
                    )}
                    {iconButton(
                      t('designer.tableGrid.moveColumnRight'),
                      <ArrowRight size={13} />,
                      () => moveColumn(1),
                      !focusedColumn || focus.column >= model.columns.length - 1,
                    )}
                    <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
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
                  </div>

                  <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3">
                    <p className="text-xs font-semibold" role="status">
                      {focusedRow
                        ? t('designer.tableGrid.cellLabel', { row: focus.row + 1, column: focusedColumn?.label })
                        : t('designer.tableCell.headerOf', { column: focusedColumn?.label })}
                    </p>
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="flex min-w-0 flex-1 basis-60 items-end gap-1">
                        <TagPicker
                          key={`${focus.row}:${focus.column}:${focusedBinding?.tagId ?? ''}`}
                          tags={tags}
                          value={focusedBinding?.tagId}
                          label={t('designer.tableGrid.cellTag')}
                          disabled={!focusedRow || !focusedColumn || tagsQuery.isLoading}
                          className="min-w-0 flex-1"
                          onChange={(tagId) => {
                            if (focusedRow && focusedColumn)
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
                            if (focusedRow && focusedColumn)
                              setBindings((current) => unbindCell(current, focusedRow.id, focusedColumn.id))
                          }}
                          aria-label={t('designer.tableGrid.unbind')}
                          title={t('designer.tableGrid.unbind')}
                        >
                          <Unlink size={13} />
                        </Button>
                      </div>
                      {focusedColumn && (
                        <>
                          <div className="w-40">
                            <ColumnAlignStrip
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
                          <NumberInput
                            label={t('designer.properties.tagTable.columnWidth')}
                            value={focusedColumn.width ?? ''}
                            placeholder={t('designer.inspector.fields.auto')}
                            min={0}
                            max={MAX_COLUMN_WIDTH}
                            unit="px"
                            containerClassName="w-36"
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
                            <SelectTrigger
                              label={t('designer.properties.tagTable.columnFill')}
                              containerClassName="w-48"
                              className="h-8 text-xs"
                            >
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
                        </>
                      )}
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
                              style={column.width ? { width: column.width, minWidth: column.width } : undefined}
                              className={cn(
                                'relative border-b border-l border-border p-0.5 font-semibold',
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
                              <span
                                role="separator"
                                aria-orientation="vertical"
                                aria-label={t('designer.tableGrid.resizeColumn', { column: column.label })}
                                onPointerDown={(event) => startResize(event, column.id)}
                                onDoubleClick={() => setColumnWidth(column.id, undefined)}
                                className="absolute right-0 top-0 z-10 h-full w-1.5 cursor-col-resize touch-none hover:bg-primary/40"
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
                                <td
                                  key={column.id}
                                  className={cn(
                                    'border-b border-l border-border p-0.5',
                                    focus.row === rowIndex &&
                                      focus.column === columnIndex &&
                                      'bg-primary/10 ring-2 ring-inset ring-primary',
                                  )}
                                >
                                  {binding?.tagId ? (
                                    <Button
                                      id={inputId(rowIndex, columnIndex)}
                                      type="button"
                                      variant="ghost"
                                      size="xs"
                                      onFocus={() => setFocus({ row: rowIndex, column: columnIndex })}
                                      onClick={() => setFocus({ row: rowIndex, column: columnIndex })}
                                      onKeyDown={(event) => handleKeyDown(event, rowIndex, columnIndex)}
                                      onPaste={(event) => handlePaste(event, rowIndex, columnIndex)}
                                      aria-label={`${label}: ${tag?.name ?? binding.tagId}`}
                                      className="h-8 w-full min-w-0 justify-start gap-1 rounded-md px-2 font-mono text-[11px] font-medium text-primary"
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
                      <div className="flex justify-center py-8">
                        <Button type="button" variant="outline" size="sm" onClick={addRow}>
                          <Plus size={13} aria-hidden="true" /> {t('designer.properties.tagTable.addRow')}
                        </Button>
                      </div>
                    )}
                  </div>
                  {pasteNotice && (
                    <p role="alert" className="text-xs text-destructive">
                      {t('designer.tableGrid.pasteLimit')}
                    </p>
                  )}
                </>
              )}
            </TabsContent>

            <TabsContent value="style">
              <TableStyleFields config={viewConfig} onConfigChange={updateConfig} />
            </TabsContent>
          </Tabs>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={requestClose}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              onClick={() => {
                onApply(
                  commitTableModel(
                    { ...widget, config: { ...widget.config, ...styleDraft, cellStyles } },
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
      <TagMultiSelectDialog
        open={pickingTags}
        onOpenChange={setPickingTags}
        tags={tags}
        max={TAG_TABLE_MAX_ROWS - model.rows.length}
        title={t('designer.properties.tagTable.addRowsFromTags')}
        description={t('designer.properties.tagTable.addRowsFromTagsHint')}
        confirmLabel={(count) => t('designer.properties.tagTable.addRowsConfirm', { count })}
        onConfirm={(picked) => {
          const patch = addTableRowsFromTags(
            { ...widget, config: { ...widget.config, columns: model.columns, rows: model.rows }, bindings },
            t,
            picked,
          ).patch
          if (patch.config) {
            const next = tagTableModel(patch.config, t)
            setModel({ columns: next.columns, rows: next.rows })
          }
          if (patch.bindings) setBindings(patch.bindings)
        }}
      />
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
