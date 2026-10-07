import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import {
  parseTableCellKey,
  tableCellDefaults,
  tableCellExists,
  tableCellOverrides,
  tagTableConfig,
  tagTableModel,
  withoutTableCellStyle,
  withTableCellStyle,
  type TagTableAlign,
} from '@/features/widgets/utils/tag-table.utils'
import { InspectorSection } from '../InspectorSection'
import { TableCellContent } from '../TableCellContent'
import { ColorWithAlphaField, TypographySectionModern } from './FigmaDesignSections'
import { InspectorHint, TextControl } from './InspectorControls'

const TAG_LIST_ALIGN: Partial<Record<string, TagTableAlign>> = { value: 'right', quality: 'center' }

interface TableCellPanelProps {
  widget: DesignerWidget
  cellKey: string
  projectId?: string
  /** Patch of the table widget (`historyGroup` keeps typing in one field as one undo step). */
  onChange: (patch: WidgetPatch, historyGroup: string) => void
  /** Back to the table's own properties. */
  onBack: () => void
}

/**
 * Properties of one table cell. Every cell is a Text widget inside the table:
 * it shows the Text typography with the table defaults as starting values and
 * stores only what the cell overrides, so "Reset" brings it back to the table.
 */
export function TableCellPanel({ widget, cellKey, projectId, onChange, onBack }: TableCellPanelProps) {
  const { t } = useTranslation()
  const config = widget.config
  const ref = parseTableCellKey(cellKey)
  const model = tagTableModel(config, t)
  const exists = ref ? tableCellExists(config, ref, t) : false
  const overrides = tableCellOverrides(config, cellKey)
  const hasOverrides = Object.keys(overrides).length > 0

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
  const align: TagTableAlign =
    ref?.kind === 'tagHeader' || ref?.kind === 'tagBody'
      ? (TAG_LIST_ALIGN[ref.column] ?? 'left')
      : (column?.align ?? (column?.kind === 'value' ? 'right' : 'left'))
  const fallback = tableCellDefaults(config, header, align)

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

      {!ref || !exists ? (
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

          <TypographySectionModern
            id="design.cellTypography"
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
    </div>
  )
}
