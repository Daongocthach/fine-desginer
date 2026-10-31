import { useState } from 'react'
import { TableGridEditorDialog } from '../TableGridEditorDialog'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, Columns3, RotateCcw } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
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
import { INSPECTOR_SCROLL_CLASS_NAME } from '../../constants/designer.constants'
import { InspectorCardList, InspectorSection } from '../InspectorSection'
import { TableCellContent } from '../TableCellContent'
import { DesignGroup } from './DesignGroup'
import { TypographySection } from './FigmaDesignSections'
import { ColorControl, InspectorHint, TextControl } from './InspectorControls'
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
  const [gridOpen, setGridOpen] = useState(false)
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

  const resetStyle = () =>
    onChange(
      { config: { ...config, cellStyles: withoutTableCellStyle(config, cellKey) } },
      `cell:${widget.id}:${cellKey}:reset`,
    )

  const valid = Boolean(ref && exists && columnRef)

  return (
    <div className="flex h-full min-h-0 w-full select-none flex-col bg-muted text-xs text-foreground dark:bg-background">
      {/* Path Table › cell, fixed above the scroll area like the identity row of a widget. */}
      <nav
        aria-label={t('designer.tableCell.breadcrumb')}
        className="flex h-10 min-w-0 shrink-0 items-center gap-1 border-b border-border/60 bg-card px-2"
      >
        <SimpleTooltip content={t('designer.tableCell.backHint')}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="h-7 min-w-0 gap-1 px-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft size={13} aria-hidden="true" />
            <span className="truncate">{widget.name || t('designer.palette.items.TAG_TABLE')}</span>
          </Button>
        </SimpleTooltip>
        <ChevronRight size={12} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <span aria-current="location" className="min-w-0 truncate text-sm font-bold text-foreground">
          {cellLabel}
        </span>
      </nav>

      <div className={INSPECTOR_SCROLL_CLASS_NAME}>
        <InspectorCardList>
          {ref && (ref.kind === 'body' || ref.kind === 'header') && (
            <Card className="border-border/70 p-2">
              <Button type="button" className="w-full" size="sm" onClick={() => setGridOpen(true)}>
                {t('designer.tableGrid.open')}
              </Button>
            </Card>
          )}
          {!valid || !ref || !columnRef ? (
            <Card className="space-y-2 border-border/70 p-4">
              <InspectorHint>{t('designer.tableCell.missing')}</InspectorHint>
              <Button type="button" variant="outline" size="sm" onClick={onBack}>
                {t('designer.tableCell.backToTable')}
              </Button>
            </Card>
          ) : (
            <>
              <DesignGroup kind="content">
                {ref.kind === 'header' && column && (
                  <TextControl
                    enableSymbols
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
                                  ? {
                                      ...row,
                                      cells: { ...row.cells, [ref.columnId]: { ...row.cells[ref.columnId], text } },
                                    }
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
                )}
              </DesignGroup>

              <DesignGroup kind="layout">
                {columnPanel ? (
                  <TableColumnSections
                    widget={widget}
                    column={columnRef}
                    name={columnName}
                    part="layout"
                    onChange={onChange}
                  />
                ) : (
                  // Quick column actions from any cell: align the whole column or open its settings.
                  <InspectorSection
                    id="design.cellColumn"
                    title={t('designer.tableCell.columnSection', { column: columnName })}
                  >
                    <ColumnAlignStrip
                      value={align}
                      onChange={(next) =>
                        onChange(
                          { config: withColumnAlign(config, columnRef, next, t) },
                          `column:${widget.id}:${ref.kind === 'body' ? ref.columnId : columnStyleKey(columnRef)}:align`,
                        )
                      }
                    />
                    {onSelectCell && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 w-full justify-start gap-1.5 text-2xs"
                        onClick={() => onSelectCell(columnHeaderKey(columnRef))}
                      >
                        <Columns3 size={12} aria-hidden="true" />
                        {t('designer.tableCell.editColumn', { column: columnName })}
                      </Button>
                    )}
                  </InspectorSection>
                )}
              </DesignGroup>

              <DesignGroup kind="style">
                {/* A tag list template is the column text style itself (column blocks below). */}
                {ref.kind !== 'tagBody' && (
                  <>
                    <TypographySection
                      id={header ? 'design.cellHeaderTypography' : 'design.cellTypography'}
                      title={header ? t('designer.tableCell.headerTypography') : undefined}
                      config={overrides}
                      fallback={fallback}
                      onConfigChange={setStyle}
                    />
                    <InspectorSection id="design.cellFill" title={t('designer.inspector.groups.fill')}>
                      <ColorControl
                        alpha
                        label={t('designer.tableCell.background')}
                        value={typeof overrides.background === 'string' ? overrides.background : undefined}
                        fallback="transparent"
                        onChange={(background) => setStyle({ background })}
                        onClear={() => setStyle({ background: undefined })}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 w-full gap-1.5 text-2xs"
                        disabled={!hasOverrides}
                        onClick={resetStyle}
                      >
                        <RotateCcw size={12} aria-hidden="true" />
                        {t('designer.tableCell.reset')}
                      </Button>
                    </InspectorSection>
                  </>
                )}
                {columnPanel && (
                  <TableColumnSections
                    widget={widget}
                    column={columnRef}
                    name={columnName}
                    part="style"
                    onChange={onChange}
                  />
                )}
              </DesignGroup>
            </>
          )}
        </InspectorCardList>
      </div>
      <TableGridEditorDialog
        open={gridOpen}
        onOpenChange={setGridOpen}
        widget={widget}
        projectId={projectId}
        onApply={(patch) => onChange(patch, `table:${widget.id}:grid`)}
      />
    </div>
  )
}
