import { useTranslation } from 'react-i18next'
import {
  BetweenHorizontalEnd,
  BetweenHorizontalStart,
  BetweenVerticalEnd,
  BetweenVerticalStart,
  Columns3,
  Eraser,
  Link2,
  Redo2,
  Rows3,
  Undo2,
} from 'lucide-react'
import type { TableGridEditor } from '../../hooks/useTableGridEditor'
import { ToolButton, ToolbarDivider } from './TableGridToolButton'

/** Row / column actions above the grid, with the table size and the number of bound cells. */
export function TableGridToolbar({ editor }: { editor: TableGridEditor }) {
  const { t } = useTranslation()
  const { draft, edits, model, focus, focusedRow, focusedColumn, canAddRow, canAddColumn, boundCount } = editor
  return (
    <div
      role="toolbar"
      aria-label={t('designer.tableGrid.toolbar')}
      className="flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-card px-1.5 py-1 shadow-sm"
    >
      <ToolButton label={t('designer.tableGrid.undo')} disabled={!draft.canUndo} onClick={draft.undo}>
        <Undo2 size={14} />
      </ToolButton>
      <ToolButton label={t('designer.tableGrid.redo')} disabled={!draft.canRedo} onClick={draft.redo}>
        <Redo2 size={14} />
      </ToolButton>
      <ToolbarDivider />
      <ToolButton
        label={t('designer.tableGrid.insertRowAbove')}
        disabled={!canAddRow}
        onClick={() => edits.insertRow(Math.max(0, focus.row))}
      >
        <BetweenHorizontalStart size={14} />
      </ToolButton>
      <ToolButton
        label={t('designer.tableGrid.insertRowBelow')}
        disabled={!canAddRow}
        onClick={() => edits.insertRow(focus.row + 1)}
      >
        <BetweenHorizontalEnd size={14} />
      </ToolButton>
      <ToolButton
        label={t('designer.tableGrid.removeRow')}
        danger
        disabled={!focusedRow}
        onClick={() => edits.removeRowAt(focus.row)}
      >
        <Rows3 size={14} />
      </ToolButton>
      <ToolbarDivider />
      <ToolButton
        label={t('designer.tableGrid.insertColumnLeft')}
        disabled={!canAddColumn}
        onClick={() => edits.insertColumn(focus.column)}
      >
        <BetweenVerticalStart size={14} />
      </ToolButton>
      <ToolButton
        label={t('designer.tableGrid.insertColumnRight')}
        disabled={!canAddColumn}
        onClick={() => edits.insertColumn(focus.column + 1)}
      >
        <BetweenVerticalEnd size={14} />
      </ToolButton>
      <ToolButton
        label={t('designer.tableGrid.removeColumn')}
        danger
        disabled={model.columns.length <= 1}
        onClick={() => edits.removeColumnAt(focus.column)}
      >
        <Columns3 size={14} />
      </ToolButton>
      <ToolbarDivider />
      <ToolButton
        label={t('designer.tableGrid.clearCell')}
        disabled={!focusedColumn}
        onClick={() => edits.clearCell(focus.row, focus.column)}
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
  )
}
