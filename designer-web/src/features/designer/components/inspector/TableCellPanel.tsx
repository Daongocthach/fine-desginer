import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, Columns3, RotateCcw } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import {
  columnHeaderKey,
  columnRefOfCell,
  columnStyleKey,
  parseTableCellKey,
  tableBodyCellBase,
  tableCellDefaults,
  tableCellExists,
  tableCellOverrides,
  tableColumnAlign,
  tagTableConfig,
  tagTableModel,
  withColumnAlign,
  withoutTableCellStyle,
  withTableCellStyle,
} from '@/features/widgets/utils/tag-table.utils'
import { InspectorSection } from '../InspectorSection'
import { TableCellContent } from '../TableCellContent'
import { ColorWithAlphaField, TypographySectionModern } from './FigmaDesignSections'
import { InspectorHint, TextControl } from './InspectorControls'
import { ColumnAlignStrip, TableColumnSections } from './TableColumnSections'

interface TableCellPanelProps {
  widget: DesignerWidget
  cellKey: string
  projectId?: string
  /** Patch of the table widget (`historyGroup` keeps typing in one field as one undo step). */
  onChange: (patch: WidgetPatch, historyGroup: string) => void
  /** Back to the table's own properties. */
  onBack: () => void
  /** Selects another cell of the same table (e.g. the column header from a body cell). */
  onSelectCell?: (cellKey: string) => void
}

/**
 * Properties of one table cell. Every cell is a Text widget inside the table:
 * it shows the Text typography with the table (and column) defaults as
 * starting values and stores only what the cell overrides, so "Reset" brings
 * it back. A selected header (or tag list column template) also edits its
 * whole column: alignment, width, text style and value rules.
 */
export function TableCellPanel({ widget, cellKey, projectId, onChange, onBack, onSelectCell }: TableCellPanelProps) {
  const { t } = useTranslation()
  const config = widget.config
  const ref = parseTableCellKey(cellKey)
  const model = tagTableModel(config, t)
  const exists = ref ? tableCellExists(config, ref, t) : false
  const overrides = tableCellOverrides(config, cellKey)
  const hasOverrides = Object.keys(overrides).length > 0
  const columnRef = ref ? columnRefOfCell(ref) : undefined

  const columnIndex =
    ref && (ref.kind === 'header' || ref.kind === 'body')
      ? model.columns.findIndex((item) => item.id === ref.columnId)
      : -1
  const column = columnIndex >= 0 ? model.columns[columnIndex] : undefined
  const columnName =
    ref?.kind === 'tagHeader' || ref?.kind === 'tagBody'
      ? t(`widgets.tagTable.tagColumns.${ref.column}`)
      : column?.label || t('designer.properties.tagTable.columnName', { index: columnIndex + 1 })
  const rowIndex = ref?.kind === 'body' ? model.rows.findIndex((row) => row.id === ref.rowId) : -1
  const header = ref?.kind === 'header' || ref?.kind === 'tagHeader'
  const align = columnRef ? tableColumnAlign(config, columnRef, t) : 'left'
  const fallback =
    ref?.kind === 'body' && columnRef
      ? tableBodyCellBase(config, columnStyleKey(columnRef), align)
      : tableCellDefaults(config, header, align)
  // A header or tag list template stands for its whole column.
  const columnPanel = ref?.kind === 'header' || ref?.kind === 'tagHeader' || ref?.kind === 'tagBody'

  const cellLabel =
    ref?.kind === 'header'
      ? t('designer.tableCell.headerOf', { column: columnName })
      : ref?.kind === 'body'
        ? t('designer.tableCell.cellOf', { row: rowIndex + 1, column: columnName })
        : ref?.kind === 'tagHeader'
          ? t('designer.tableCell.headerOf', { column: columnName })
          : t('designer.tableCell.templateOf', { column: columnName })

  const setStyle = (patch: WidgetConfig) =>
    onChange(
      { config: { ...config, cellStyles: withTableCellStyle(config, cellKey, patch) } },
      `cell:${widget.id}:${cellKey}:${Object.keys(patch).sort().join(',')}`,
    )

  return (
    <div className="flex min-h-0 flex-col">
      <nav
        aria-label={t('designer.tableCell.breadcrumb')}
        className="flex min-w-0 items-center gap-1 border-b border-border/60 px-2 py-1.5 text-xs"
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onBack}
          className="h-7 min-w-0 gap-1 px-1.5 text-xs font-medium"
          title={t('designer.tableCell.backHint')}
        >
          <ChevronLeft size={13} aria-hidden="true" />
          <span className="truncate">{widget.name || t('designer.palette.items.TAG_TABLE')}</span>
        </Button>
        <ChevronRight size={12} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <span aria-current="location" className="min-w-0 truncate font-semibold text-foreground">
          {cellLabel}
        </span>
      </nav>

      {!ref || !exists || !columnRef ? (
        <div className="space-y-2 p-4">
          <InspectorHint>{t('designer.tableCell.missing')}</InspectorHint>
          <Button type="button" variant="outline" size="sm" onClick={onBack}>
            {t('designer.tableCell.backToTable')}
          </Button>
        </div>
      ) : (
        <>
          <InspectorSection id="design.cellContent" title={t('designer.inspector.groups.content')}>
            <div className="space-y-2">
              {ref.kind === 'header' && column && (
                <TextControl
                  label={t('designer.tableCell.headerText')}
                  value={column.label}
                  onChange={(label) =>
                    onChange(
                      {
                        config: {
                          ...config,
                          ...tagTableConfig({
                            ...model,
                            columns: model.columns.map((item) => (item.id === column.id ? { ...item, label } : item)),
                          }),
                        },
                      },
                      `cell:${widget.id}:${cellKey}:label`,
                    )
                  }
                />
              )}
              {ref.kind === 'body' && (
                <>
                  <TableCellContent
                    widget={widget}
                    projectId={projectId}
                    rowId={ref.rowId}
                    columnId={ref.columnId}
                    label={columnName}
                    text={model.rows[rowIndex]?.cells[ref.columnId]?.text ?? ''}
                    onTextChange={(text) =>
                      onChange(
                        {
                          config: {
                            ...config,
                            ...tagTableConfig({
                              ...model,
                              rows: model.rows.map((row) =>
                                row.id === ref.rowId
                                  ? { ...row, cells: { ...row.cells, [ref.columnId]: { text } } }
                                  : row,
                              ),
                            }),
                          },
                        },
                        `cell:${widget.id}:${cellKey}:text`,
                      )
                    }
                    onBindingsChange={(bindings) => onChange({ bindings }, `cell:${widget.id}:${cellKey}:binding`)}
                  />
                  {/* Quick column actions from any cell: align the whole column or open its settings. */}
                  <div className="space-y-1.5 rounded-lg border border-dashed border-border p-2">
                    <ColumnAlignStrip
                      value={align}
                      onChange={(next) =>
                        onChange(
                          { config: withColumnAlign(config, columnRef, next, t) },
                          `column:${widget.id}:${ref.columnId}:align`,
                        )
                      }
                    />
                    {onSelectCell && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="h-7 w-full justify-start gap-1.5 text-[11px]"
                        onClick={() => onSelectCell(columnHeaderKey(columnRef))}
                      >
                        <Columns3 size={12} aria-hidden="true" />
                        {t('designer.tableCell.editColumn', { column: columnName })}
                      </Button>
                    )}
                  </div>
                </>
              )}
              {(ref.kind === 'tagHeader' || ref.kind === 'tagBody') && (
                <InspectorHint>
                  {ref.kind === 'tagHeader'
                    ? t('designer.tableCell.tagHeaderHint')
                    : t('designer.tableCell.tagTemplateHint', { column: columnName })}
                </InspectorHint>
              )}
            </div>
          </InspectorSection>

          {columnPanel && (
            <TableColumnSections widget={widget} column={columnRef} name={columnName} onChange={onChange} />
          )}

          {/* A tag list template is the column text style itself (shown above). */}
          {ref.kind !== 'tagBody' && (
            <>
              <TypographySectionModern
                id={header ? 'design.cellHeaderTypography' : 'design.cellTypography'}
                title={header ? t('designer.tableCell.headerTypography') : undefined}
                config={overrides}
                fallback={fallback}
                onConfigChange={setStyle}
              />

              <InspectorSection id="design.cellFill" title={t('designer.inspector.groups.fill')}>
                <ColorWithAlphaField
                  label={t('designer.tableCell.background')}
                  value={typeof overrides.background === 'string' ? overrides.background : undefined}
                  fallback="transparent"
                  onChange={(background) => setStyle({ background })}
                  onClear={() => setStyle({ background: undefined })}
                />
              </InspectorSection>

              <div className="p-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full gap-1.5"
                  disabled={!hasOverrides}
                  onClick={() =>
                    onChange(
                      { config: { ...config, cellStyles: withoutTableCellStyle(config, cellKey) } },
                      `cell:${widget.id}:${cellKey}:reset`,
                    )
                  }
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  {t('designer.tableCell.reset')}
                </Button>
                <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
                  {t('designer.tableCell.escapeHint')}
                </p>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
