import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Link2,
  ListPlus,
  Plus,
  Table2,
  Trash2,
} from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Input } from '@/common/components/ui/input'
import { NumberInput } from '@/common/components/ui/number-input'
import { Label } from '@/common/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { useProjectTagSummary, useProjectTags } from '@/features/tags/hooks'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { addTableRowsFromTags, commitTableModel, newTableColumn } from '@/features/widgets/utils/table-edit.utils'
import {
  TAG_LIST_COLUMNS,
  TAG_LIST_MAX_PAGE_SIZE,
  TAG_TABLE_COLUMN_FILLS,
  tagListSettings,
  tagTableRowSource,
  type TagListColumn,
  type TagTableAlign,
  type TagTableColumnFill,
  type TagTableRowSource,
  TAG_TABLE_MAX_COLUMNS,
  TAG_TABLE_MAX_ROWS,
  cellBinding,
  columnFill,
  defaultColumnAlign,
  moveItem,
  newTableId,
  tagTableModel,
  withColumnAlign,
  withColumnFill,
  withColumnWidth,
  type TagTableModel,
} from '@/features/widgets/utils/tag-table.utils'
import type { DesignerTag, DesignerWidget, WidgetBinding, WidgetPatch } from '@/features/widgets/types'
import { SegmentedControl } from './inspector/InspectorControls'
import { TableCellContent } from './TableCellContent'
import { TableGridEditorDialog } from './TableGridEditorDialog'
import { TagMultiSelectDialog } from './TagMultiSelectDialog'

const NO_TAGS: DesignerTag[] = []

interface TagTableEditorProps {
  widget: DesignerWidget
  projectId?: string
  onChange: (patch: WidgetPatch) => void
}

/**
 * Rows of a status table: hand-made rows whose cells are text or tags, or a tag
 * list (one row per project tag, paged by the server; see `tagListSettings`).
 */
export function TagTableEditor({ widget, projectId, onChange }: TagTableEditorProps) {
  const { t } = useTranslation()
  const rowSource = tagTableRowSource(widget.config)
  return (
    <div className="space-y-3">
      <Select
        value={rowSource}
        onValueChange={(value) => onChange({ config: { ...widget.config, rowSource: value as TagTableRowSource } })}
      >
        <SelectTrigger label={t('designer.properties.tagTable.rowSource')} className="h-8 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="cells">{t('designer.properties.tagTable.rowSourceCells')}</SelectItem>
          <SelectItem value="tags">{t('designer.properties.tagTable.rowSourceTags')}</SelectItem>
        </SelectContent>
      </Select>
      {rowSource === 'tags' ? (
        <TagListSourceEditor widget={widget} projectId={projectId} onChange={onChange} />
      ) : (
        <CellTableEditor widget={widget} projectId={projectId} onChange={onChange} />
      )}
    </div>
  )
}

const ALL_CONNECTIONS = '__all__'

/** Filter and columns of a tag list table; never loads the project's whole tag list. */
function TagListSourceEditor({ widget, projectId, onChange }: TagTableEditorProps) {
  const { t } = useTranslation()
  const settings = tagListSettings(widget.config)
  const q = settings.q ?? ''
  const connections = useProjectTagSummary(projectId, '')
  const matches = useProjectTagSummary(projectId, q)
  const matched = settings.datasourceId
    ? (matches.data?.groups.find((group) => group.datasourceId === settings.datasourceId)?.count ?? 0)
    : matches.data?.matched
  const update = (patch: WidgetPatch['config']) => onChange({ config: { ...widget.config, ...patch } })
  const toggleColumn = (column: TagListColumn, checked: boolean) => {
    const next = TAG_LIST_COLUMNS.filter((item) => (item === column ? checked : settings.columns.includes(item)))
    if (next.length) update({ tagColumns: next })
  }

  return (
    <div className="space-y-3">
      <Input
        key={`filter:${q}`}
        label={t('designer.properties.tagTable.tagFilter')}
        hint={t('designer.properties.tagTable.tagFilterHint')}
        placeholder={t('designer.properties.tagTable.tagFilterPlaceholder')}
        defaultValue={q}
        maxLength={200}
        onBlur={(event) => {
          const value = event.target.value.trim()
          if (value !== q) update({ tagFilter: value })
        }}
        className="h-8 text-xs"
      />
      <Select
        value={settings.datasourceId ?? ALL_CONNECTIONS}
        onValueChange={(value) => update({ tagDatasourceId: value === ALL_CONNECTIONS ? '' : value })}
      >
        <SelectTrigger label={t('designer.properties.tagTable.tagConnection')} className="h-8 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_CONNECTIONS}>{t('designer.properties.tagTable.allConnections')}</SelectItem>
          {(connections.data?.groups ?? []).map((group) => (
            <SelectItem key={group.datasourceId} value={group.datasourceId}>
              {group.name || group.datasourceId} ({group.count.toLocaleString()})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {matched !== undefined && (
        <p role="status" className="text-[11px] text-muted-foreground">
          {t('designer.properties.tagTable.tagMatches', { count: matched })}
        </p>
      )}
      <fieldset className="space-y-1.5">
        <legend className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {t('designer.properties.tagTable.columns')}
        </legend>
        {TAG_LIST_COLUMNS.map((column) => {
          const id = `${widget.id}-tag-column-${column}`
          const checked = settings.columns.includes(column)
          return (
            <div key={column} className="flex items-center gap-2">
              <Checkbox
                id={id}
                checked={checked}
                disabled={checked && settings.columns.length <= 1}
                onCheckedChange={(value) => toggleColumn(column, value === true)}
              />
              <Label htmlFor={id} className="text-xs font-normal">
                {t(`widgets.tagTable.tagColumns.${column}`)}
              </Label>
            </div>
          )
        })}
      </fieldset>
      <p className="text-[10px] leading-4 text-muted-foreground">
        {t('designer.properties.tagTable.tagListHint', { max: TAG_LIST_MAX_PAGE_SIZE })}
      </p>
    </div>
  )
}

const ALIGN_ICONS: Record<TagTableAlign, typeof AlignLeft> = {
  left: AlignLeft,
  center: AlignCenter,
  right: AlignRight,
}

/**
 * Columns, rows and cells of a status table. Each cell holds static text or a
 * tag; tag cells are stored as `cell_<row>_<column>` bindings of the widget.
 */
function CellTableEditor({ widget, projectId, onChange }: TagTableEditorProps) {
  const { t } = useTranslation()
  const tagsQuery = useProjectTags(projectId)
  const allTags = tagsQuery.data ?? NO_TAGS
  const tags = useMemo(() => allTags.filter((tag) => tagBelongsToProject(tag, projectId)), [allTags, projectId])
  const model = tagTableModel(widget.config, t)
  const bindings = widget.bindings ?? []
  const [openRowId, setOpenRowId] = useState<string>()
  const [pickingTags, setPickingTags] = useState(false)
  const [gridOpen, setGridOpen] = useState(false)

  // Removing a row or column also drops the bindings, text styles and rules of its cells.
  const commit = (next: TagTableModel, nextBindings: WidgetBinding[] = bindings) =>
    onChange(commitTableModel(widget, { columns: next.columns, rows: next.rows }, nextBindings))

  const addColumn = (value: boolean) => {
    if (model.columns.length >= TAG_TABLE_MAX_COLUMNS) return
    const label = value ? t('designer.properties.tagTable.newValueColumn') : t('designer.properties.tagTable.newColumn')
    commit({ ...model, columns: [...model.columns, newTableColumn(model, label, value)] })
  }

  const addRow = () => {
    if (model.rows.length >= TAG_TABLE_MAX_ROWS) return
    const id = newTableId(
      'r',
      model.rows.map((row) => row.id),
    )
    commit({ ...model, rows: [...model.rows, { id, cells: {} }] })
    setOpenRowId(id)
  }

  const setCellText = (rowId: string, columnId: string, text: string) =>
    commit({
      ...model,
      rows: model.rows.map((row) =>
        row.id === rowId ? { ...row, cells: { ...row.cells, [columnId]: { text } } } : row,
      ),
    })

  const columnName = (index: number, label: string) =>
    label || t('designer.properties.tagTable.columnName', { index: index + 1 })
  const rowName = (index: number) => t('designer.properties.tagTable.rowLabel', { index: index + 1 })
  const firstColumn = model.columns[0]
  const freeRows = TAG_TABLE_MAX_ROWS - model.rows.length

  return (
    <div className="space-y-3">
      {model.isSample && (
        <p className="rounded-md border border-dashed border-border p-2 text-[11px] text-muted-foreground">
          {t('designer.properties.tagTable.sampleHint')}
        </p>
      )}

      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="h-8 w-full gap-1.5 rounded-lg text-[11px]"
        onClick={() => setGridOpen(true)}
      >
        <Table2 size={13} aria-hidden="true" /> {t('designer.tableGrid.open')}
      </Button>

      <div className="space-y-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {t('designer.properties.tagTable.columns')}
        </h4>
        {model.columns.map((column, index) => {
          const name = columnName(index, column.label)
          const ref = { mode: 'cells' as const, columnId: column.id }
          return (
            <div key={column.id} className="space-y-2 rounded-lg border border-border bg-muted/20 p-2">
              {/* Narrow inspector: name and actions on one line, alignment and width below. */}
              <div className="flex items-end gap-0.5">
                <Input
                  label={t('designer.properties.tagTable.columnName', { index: index + 1 })}
                  value={column.label}
                  onChange={(event) =>
                    commit({
                      ...model,
                      columns: model.columns.map((item) =>
                        item.id === column.id ? { ...item, label: event.target.value } : item,
                      ),
                    })
                  }
                  containerClassName="min-w-0 flex-1"
                  className="h-8 text-xs"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="mb-1 shrink-0"
                  disabled={index === 0}
                  onClick={() => commit({ ...model, columns: moveItem(model.columns, index, -1) })}
                  aria-label={t('designer.properties.tagTable.moveColumnUp', { name })}
                  title={t('designer.properties.tagTable.moveColumnUp', { name })}
                >
                  <ArrowUp size={12} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="mb-1 shrink-0"
                  disabled={index === model.columns.length - 1}
                  onClick={() => commit({ ...model, columns: moveItem(model.columns, index, 1) })}
                  aria-label={t('designer.properties.tagTable.moveColumnDown', { name })}
                  title={t('designer.properties.tagTable.moveColumnDown', { name })}
                >
                  <ArrowDown size={12} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="mb-1 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  disabled={model.columns.length <= 1}
                  onClick={() => commit({ ...model, columns: model.columns.filter((item) => item.id !== column.id) })}
                  aria-label={t('designer.properties.tagTable.removeColumn', { name })}
                  title={t('designer.properties.tagTable.removeColumn', { name })}
                >
                  <Trash2 size={12} />
                </Button>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-end gap-2">
                <div className="min-w-0 space-y-1">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    {t('designer.properties.tagTable.columnAlign')}
                  </span>
                  <SegmentedControl
                    hideLabel
                    label={t('designer.properties.tagTable.columnAlignOf', { name })}
                    value={defaultColumnAlign(column)}
                    options={(['left', 'center', 'right'] as const).map((align) => {
                      const Icon = ALIGN_ICONS[align]
                      return {
                        value: align,
                        label: t(`designer.tableCell.alignColumn.${align}`),
                        icon: <Icon size={13} aria-hidden="true" />,
                      }
                    })}
                    onChange={(align) => onChange({ config: withColumnAlign(widget.config, ref, align, t) })}
                  />
                </div>
                <NumberInput
                  label={t('designer.properties.tagTable.columnWidth')}
                  placeholder={t('designer.inspector.fields.auto')}
                  value={column.width ?? ''}
                  min={0}
                  max={2000}
                  unit="px"
                  containerClassName="min-w-0"
                  className="h-8 text-xs"
                  onValueChange={(width) =>
                    onChange({
                      config: withColumnWidth(widget.config, ref, width && width >= 16 ? width : undefined, t),
                    })
                  }
                />
              </div>
              <Select
                value={columnFill(column, model.columns)}
                onValueChange={(fill) =>
                  onChange({ config: withColumnFill(widget.config, column.id, fill as TagTableColumnFill, t) })
                }
              >
                <SelectTrigger
                  label={t('designer.properties.tagTable.columnFill')}
                  containerClassName="min-w-0"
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
            </div>
          )
        })}
        <div className="grid grid-cols-2 gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 min-w-0 gap-1 rounded-lg px-2 text-[11px]"
            disabled={model.columns.length >= TAG_TABLE_MAX_COLUMNS}
            onClick={() => addColumn(true)}
            title={t('designer.properties.tagTable.addValueColumn')}
          >
            <Plus size={12} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{t('designer.properties.tagTable.addValueColumn')}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 min-w-0 gap-1 rounded-lg px-2 text-[11px]"
            disabled={model.columns.length >= TAG_TABLE_MAX_COLUMNS}
            onClick={() => addColumn(false)}
            title={t('designer.properties.tagTable.addTextColumn')}
          >
            <Plus size={12} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{t('designer.properties.tagTable.addTextColumn')}</span>
          </Button>
        </div>
        {model.columns.length >= TAG_TABLE_MAX_COLUMNS && (
          <p className="text-[10px] text-muted-foreground">
            {t('designer.properties.tagTable.maxColumns', { count: TAG_TABLE_MAX_COLUMNS })}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {t('designer.properties.tagTable.rows')}
        </h4>
        {model.rows.length === 0 && (
          <p className="text-[11px] text-muted-foreground">{t('designer.properties.tagTable.emptyRows')}</p>
        )}
        {model.rows.map((row, rowIndex) => {
          const open = openRowId === row.id
          const summary = (firstColumn && row.cells[firstColumn.id]?.text) || rowName(rowIndex)
          const boundCount = model.columns.filter((column) => cellBinding(bindings, row.id, column.id)?.tagId).length
          return (
            <div key={row.id} className="rounded-lg border border-border">
              <div className="flex items-center gap-1 px-1.5 py-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 min-w-0 flex-1 justify-start gap-1 px-1.5 text-left text-xs font-medium"
                  aria-expanded={open}
                  onClick={() => setOpenRowId(open ? undefined : row.id)}
                >
                  {open ? <ChevronDown size={12} aria-hidden="true" /> : <ChevronRight size={12} aria-hidden="true" />}
                  <span className="truncate">{summary}</span>
                  {boundCount > 0 && (
                    <Badge variant="outline" size="sm" className="ml-auto h-4 shrink-0 gap-0.5 px-1 text-[9px]">
                      <Link2 size={9} aria-hidden="true" /> {boundCount}
                    </Badge>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={rowIndex === 0}
                  onClick={() => commit({ ...model, rows: moveItem(model.rows, rowIndex, -1) })}
                  aria-label={t('designer.properties.tagTable.moveRowUp', { name: rowName(rowIndex) })}
                  title={t('designer.properties.tagTable.moveRowUp', { name: rowName(rowIndex) })}
                >
                  <ArrowUp size={12} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={rowIndex === model.rows.length - 1}
                  onClick={() => commit({ ...model, rows: moveItem(model.rows, rowIndex, 1) })}
                  aria-label={t('designer.properties.tagTable.moveRowDown', { name: rowName(rowIndex) })}
                  title={t('designer.properties.tagTable.moveRowDown', { name: rowName(rowIndex) })}
                >
                  <ArrowDown size={12} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => commit({ ...model, rows: model.rows.filter((item) => item.id !== row.id) })}
                  aria-label={t('designer.properties.tagTable.removeRow', { name: rowName(rowIndex) })}
                  title={t('designer.properties.tagTable.removeRow', { name: rowName(rowIndex) })}
                >
                  <Trash2 size={12} />
                </Button>
              </div>

              {open && (
                <div className="space-y-2.5 border-t border-border px-2 py-2">
                  {model.columns.map((column, columnIndex) => (
                    <TableCellContent
                      key={column.id}
                      widget={widget}
                      projectId={projectId}
                      rowId={row.id}
                      columnId={column.id}
                      label={columnName(columnIndex, column.label)}
                      text={row.cells[column.id]?.text ?? ''}
                      onTextChange={(text) => setCellText(row.id, column.id, text)}
                      onBindingsChange={(next) => commit(model, next)}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })}

        <div className="grid grid-cols-2 gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 min-w-0 gap-1 rounded-lg px-2 text-[11px]"
            disabled={freeRows <= 0}
            onClick={addRow}
          >
            <Plus size={12} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{t('designer.properties.tagTable.addRow')}</span>
          </Button>
          {projectId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 min-w-0 gap-1 rounded-lg px-2 text-[11px]"
              disabled={freeRows <= 0 || tagsQuery.isLoading}
              onClick={() => setPickingTags(true)}
              title={t('designer.properties.tagTable.addRowsFromTags')}
            >
              <ListPlus size={12} aria-hidden="true" className="shrink-0" />
              <span className="truncate">{t('designer.properties.tagTable.addRowsFromTags')}</span>
            </Button>
          )}
        </div>
        {model.rows.length >= TAG_TABLE_MAX_ROWS && (
          <p className="text-[10px] text-muted-foreground">
            {t('designer.properties.tagTable.maxRows', { count: TAG_TABLE_MAX_ROWS })}
          </p>
        )}
        <p className="text-[10px] leading-4 text-muted-foreground">{t('designer.properties.tagTable.bindingHint')}</p>
      </div>

      <TagMultiSelectDialog
        open={pickingTags}
        onOpenChange={setPickingTags}
        tags={tags}
        max={Math.max(0, freeRows)}
        title={t('designer.properties.tagTable.addRowsFromTags')}
        description={t('designer.properties.tagTable.addRowsFromTagsHint')}
        confirmLabel={(count) => t('designer.properties.tagTable.addRowsConfirm', { count })}
        onConfirm={(picked) => onChange(addTableRowsFromTags(widget, t, picked).patch)}
      />
      <TableGridEditorDialog
        open={gridOpen}
        onOpenChange={setGridOpen}
        widget={widget}
        projectId={projectId}
        onApply={onChange}
      />
    </div>
  )
}
