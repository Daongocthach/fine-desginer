import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Link2, Plus, Trash2, Unlink, X } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { useProjectTagSummary, useProjectTags } from '@/features/tags/hooks'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import {
  TAG_LIST_COLUMNS,
  TAG_LIST_MAX_PAGE_SIZE,
  tagListSettings,
  tagTableRowSource,
  type TagListColumn,
  type TagTableRowSource,
  TAG_TABLE_MAX_COLUMNS,
  TAG_TABLE_MAX_ROWS,
  bindCell,
  cellBinding,
  cellFormat,
  moveItem,
  newTableId,
  pruneCellBindings,
  setCellFormat,
  tagTableConfig,
  tagTableModel,
  unbindCell,
  type TagTableColumnKind,
  type TagTableModel,
} from '@/features/widgets/utils/tag-table.utils'
import type { DesignerTag, DesignerWidget, WidgetBinding, WidgetPatch } from '@/features/widgets/types'
import { TagPicker } from './TagPicker'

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

/**
 * Columns, rows and cells of a status table. Each cell holds static text or a
 * tag; tag cells are stored as `cell_<row>_<column>` bindings of the widget.
 */
function CellTableEditor({ widget, projectId, onChange }: TagTableEditorProps) {
  const { t } = useTranslation()
  const tagsQuery = useProjectTags(projectId)
  const allTags = tagsQuery.data ?? NO_TAGS
  const tags = useMemo(() => allTags.filter((tag) => tagBelongsToProject(tag, projectId)), [allTags, projectId])
  const tagById = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags])
  const model = tagTableModel(widget.config, t)
  const bindings = widget.bindings ?? []
  const [openRowId, setOpenRowId] = useState<string>()
  /** Cell whose tag picker is open before a tag is chosen. */
  const [pickingCell, setPickingCell] = useState<string>()

  const commit = (next: TagTableModel, nextBindings: WidgetBinding[] = bindings) =>
    onChange({
      config: { ...widget.config, ...tagTableConfig(next) },
      bindings: pruneCellBindings(nextBindings, next),
    })

  const addColumn = (kind: TagTableColumnKind) => {
    if (model.columns.length >= TAG_TABLE_MAX_COLUMNS) return
    const id = newTableId(
      'c',
      model.columns.map((column) => column.id),
    )
    const label =
      kind === 'value' ? t('designer.properties.tagTable.newValueColumn') : t('designer.properties.tagTable.newColumn')
    commit({ ...model, columns: [...model.columns, { id, label, kind }] })
  }

  const addRow = (tag?: { id: string; name: string }) => {
    if (model.rows.length >= TAG_TABLE_MAX_ROWS) return
    const id = newTableId(
      'r',
      model.rows.map((row) => row.id),
    )
    const firstText = model.columns.find((column) => column.kind === 'text')
    const cells = tag && firstText ? { [firstText.id]: { text: tag.name } } : {}
    // A row added from a tag shows that tag in every value column.
    const nextBindings = tag
      ? model.columns
          .filter((column) => column.kind === 'value')
          .reduce((current, column) => bindCell(current, widget.id, id, column.id, tag.id), bindings)
      : bindings
    commit({ ...model, rows: [...model.rows, { id, cells }] }, nextBindings)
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

  return (
    <div className="space-y-3">
      {model.isSample && (
        <p className="rounded-md border border-dashed border-border p-2 text-[11px] text-muted-foreground">
          {t('designer.properties.tagTable.sampleHint')}
        </p>
      )}

      <div className="space-y-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {t('designer.properties.tagTable.columns')}
        </h4>
        {model.columns.map((column, index) => (
          <div key={column.id} className="flex items-end gap-1">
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
            <Select
              value={column.kind}
              onValueChange={(kind) =>
                commit({
                  ...model,
                  columns: model.columns.map((item) =>
                    item.id === column.id ? { ...item, kind: kind as TagTableColumnKind } : item,
                  ),
                })
              }
            >
              <SelectTrigger
                label={t('designer.properties.tagTable.columnKind')}
                containerClassName="w-24 shrink-0"
                className="h-8 text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="text">{t('designer.properties.tagTable.kindText')}</SelectItem>
                <SelectItem value="value">{t('designer.properties.tagTable.kindValue')}</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="mb-1"
              disabled={index === 0}
              onClick={() => commit({ ...model, columns: moveItem(model.columns, index, -1) })}
              aria-label={t('designer.properties.tagTable.moveColumnUp', { name: columnName(index, column.label) })}
              title={t('designer.properties.tagTable.moveColumnUp', { name: columnName(index, column.label) })}
            >
              <ArrowUp size={12} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="mb-1"
              disabled={index === model.columns.length - 1}
              onClick={() => commit({ ...model, columns: moveItem(model.columns, index, 1) })}
              aria-label={t('designer.properties.tagTable.moveColumnDown', { name: columnName(index, column.label) })}
              title={t('designer.properties.tagTable.moveColumnDown', { name: columnName(index, column.label) })}
            >
              <ArrowDown size={12} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="mb-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              disabled={model.columns.length <= 1}
              onClick={() => commit({ ...model, columns: model.columns.filter((item) => item.id !== column.id) })}
              aria-label={t('designer.properties.tagTable.removeColumn', { name: columnName(index, column.label) })}
              title={t('designer.properties.tagTable.removeColumn', { name: columnName(index, column.label) })}
            >
              <Trash2 size={12} />
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2 text-[11px]"
            disabled={model.columns.length >= TAG_TABLE_MAX_COLUMNS}
            onClick={() => addColumn('value')}
          >
            <Plus size={12} aria-hidden="true" /> {t('designer.properties.tagTable.addValueColumn')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2 text-[11px]"
            disabled={model.columns.length >= TAG_TABLE_MAX_COLUMNS}
            onClick={() => addColumn('text')}
          >
            <Plus size={12} aria-hidden="true" /> {t('designer.properties.tagTable.addTextColumn')}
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
                  {model.columns.map((column, columnIndex) => {
                    const label = columnName(columnIndex, column.label)
                    const binding = cellBinding(bindings, row.id, column.id)
                    const cellKey = `${row.id}:${column.id}`
                    if (binding?.tagId || pickingCell === cellKey) {
                      const tag = binding?.tagId ? tagById.get(binding.tagId) : undefined
                      return (
                        <div key={column.id} className="space-y-1.5 rounded-md bg-muted/40 p-1.5">
                          <div className="flex items-end gap-1">
                            <TagPicker
                              tags={tags}
                              value={binding?.tagId}
                              label={t('designer.properties.tagTable.cellTag', { column: label })}
                              className="min-w-0 flex-1"
                              onChange={(tagId) => {
                                setPickingCell(undefined)
                                commit(model, bindCell(bindings, widget.id, row.id, column.id, tagId))
                              }}
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              className="mb-1"
                              onClick={() => {
                                setPickingCell(undefined)
                                if (binding) commit(model, unbindCell(bindings, row.id, column.id))
                              }}
                              aria-label={
                                binding
                                  ? t('designer.properties.tagTable.unbindTag', { column: label })
                                  : t('common.cancel')
                              }
                              title={
                                binding
                                  ? t('designer.properties.tagTable.unbindTag', { column: label })
                                  : t('common.cancel')
                              }
                            >
                              {binding ? <Unlink size={12} /> : <X size={12} />}
                            </Button>
                          </div>
                          {binding && (
                            <Input
                              key={`${cellKey}:${cellFormat(binding)}`}
                              label={t('designer.properties.tagTable.format')}
                              hint={
                                tag?.unit
                                  ? t('designer.properties.tagTable.formatHintUnit', { unit: tag.unit })
                                  : undefined
                              }
                              placeholder={t('designer.properties.tagTable.formatPlaceholder')}
                              defaultValue={cellFormat(binding)}
                              onBlur={(event) =>
                                commit(model, setCellFormat(bindings, row.id, column.id, event.target.value))
                              }
                              className="h-8 text-xs"
                            />
                          )}
                        </div>
                      )
                    }
                    return (
                      <div key={column.id} className="flex items-end gap-1">
                        <Input
                          label={label}
                          value={row.cells[column.id]?.text ?? ''}
                          onChange={(event) => setCellText(row.id, column.id, event.target.value)}
                          containerClassName="min-w-0 flex-1"
                          className="h-8 text-xs"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="mb-1"
                          onClick={() => setPickingCell(cellKey)}
                          aria-label={t('designer.properties.tagTable.bindTag', { column: label })}
                          title={t('designer.properties.tagTable.bindTag', { column: label })}
                        >
                          <Link2 size={12} />
                        </Button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}

        <div className="space-y-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 w-full gap-1 text-[11px]"
            disabled={model.rows.length >= TAG_TABLE_MAX_ROWS}
            onClick={() => addRow()}
          >
            <Plus size={12} aria-hidden="true" /> {t('designer.properties.tagTable.addRow')}
          </Button>
          {projectId && (
            <TagPicker
              key={model.rows.length}
              tags={tags}
              label={t('designer.properties.tagTable.addRowFromTag')}
              disabled={model.rows.length >= TAG_TABLE_MAX_ROWS || tagsQuery.isLoading}
              onChange={(tagId) => {
                const tag = tagById.get(tagId)
                if (tag) addRow(tag)
              }}
            />
          )}
        </div>
        {model.rows.length >= TAG_TABLE_MAX_ROWS && (
          <p className="text-[10px] text-muted-foreground">
            {t('designer.properties.tagTable.maxRows', { count: TAG_TABLE_MAX_ROWS })}
          </p>
        )}
        <p className="text-[10px] leading-4 text-muted-foreground">{t('designer.properties.tagTable.bindingHint')}</p>
      </div>
    </div>
  )
}
