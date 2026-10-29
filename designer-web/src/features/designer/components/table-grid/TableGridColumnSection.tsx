import { useTranslation } from 'react-i18next'
import { NumberInput } from '@/common/components/ui/number-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import {
  TAG_TABLE_COLUMN_FILLS,
  columnFill,
  defaultColumnAlign,
  type TagTableColumnFill,
  type TagTableModel,
} from '@/features/widgets/utils/tag-table.utils'
import { GRID_PANEL_CARD_CLASS, GRID_SECTION_TITLE_CLASS, MAX_COLUMN_WIDTH } from '../../constants/table-grid.constants'
import type { TableGridEditor } from '../../hooks/useTableGridEditor'
import { PropRow } from '../inspector/InspectorControls'
import { ColumnAlignStrip } from '../inspector/TableColumnSections'

interface TableGridColumnSectionProps {
  editor: TableGridEditor
  column: TagTableModel['columns'][number]
}

/** Selected column: alignment, width and fill. */
export function TableGridColumnSection({ editor, column }: TableGridColumnSectionProps) {
  const { t } = useTranslation()
  const { model, focus, edits } = editor
  return (
    <section className={GRID_PANEL_CARD_CLASS} aria-label={t('designer.tableGrid.columnSection')}>
      <div className="flex items-center justify-between gap-2">
        <h3 className={GRID_SECTION_TITLE_CLASS}>{t('designer.tableGrid.columnSection')}</h3>
        <span className="min-w-0 truncate rounded-md bg-muted px-2 py-0.5 text-2xs font-medium">
          {column.label || focus.column + 1}
        </span>
      </div>
      <PropRow label={t('designer.tableCell.columnAlign')}>
        <div className="w-full">
          <ColumnAlignStrip
            hideLabel
            value={defaultColumnAlign(column)}
            onChange={(align) => edits.setColumnAlign(column.id, align)}
          />
        </div>
      </PropRow>
      <NumberInput
        label={t('designer.properties.tagTable.columnWidth')}
        value={column.width ?? ''}
        placeholder={t('designer.inspector.fields.auto')}
        min={0}
        max={MAX_COLUMN_WIDTH}
        unit="px"
        onValueChange={(width) => edits.setColumnWidth(column.id, width && width >= 16 ? width : undefined)}
      />
      <Select
        value={columnFill(column, model.columns)}
        onValueChange={(fill) => edits.setColumnFill(column.id, fill as TagTableColumnFill)}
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
  )
}
