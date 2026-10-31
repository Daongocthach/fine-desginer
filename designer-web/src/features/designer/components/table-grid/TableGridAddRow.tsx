import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { TableGridEditor } from '../../hooks/useTableGridEditor'

/** Last row of the grid: a button that appends a row. */
export function TableGridAddRow({ editor, gridLinesColor }: { editor: TableGridEditor; gridLinesColor: string }) {
  const { t } = useTranslation()
  const { model, layout, edits, canAddColumn } = editor
  return (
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
        <SimpleTooltip content={t('designer.properties.tagTable.addRow')}>
          <Button
            type="button"
            variant={null}
            size={null}
            onClick={() => edits.insertRow(model.rows.length)}
            aria-label={t('designer.properties.tagTable.addRow')}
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
        </SimpleTooltip>
      </td>
      {canAddColumn && (
        <td className="border bg-hmi-surface-muted/50" style={{ borderColor: gridLinesColor }} aria-hidden="true" />
      )}
    </tr>
  )
}
