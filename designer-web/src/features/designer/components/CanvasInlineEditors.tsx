import { useTranslation } from 'react-i18next'
import { isTableCellTextEditable } from '@/features/widgets/utils/tag-table.utils'
import type { CanvasEditState } from '../hooks/useCanvasEditState'
import type { DesignerActions } from '../stores/designer.store'
import { ChartLegendInlineEditor } from './ChartLegendInlineEditor'
import { TableCellInlineEditor } from './TableCellInlineEditor'

interface CanvasInlineEditorsProps {
  edit: CanvasEditState
  actions: DesignerActions
  zoom: number
}

/** Editors typed right on the canvas: a chart legend item and the text of a table cell. */
export function CanvasInlineEditors({ edit, actions, zoom }: CanvasInlineEditorsProps) {
  const { t } = useTranslation()
  const { editingLegend, editingLegendWidget, activeEditingCell, editingTable } = edit
  return (
    <>
      {editingLegend && editingLegendWidget && (
        <ChartLegendInlineEditor
          key={`${editingLegend.widgetId}:${editingLegend.seriesId}`}
          widget={editingLegendWidget}
          seriesId={editingLegend.seriesId}
          zoom={zoom}
          onCommit={(series) => actions.updateWidgetConfig(editingLegendWidget.id, { series })}
          onMove={(seriesId) => edit.setEditingLegend({ widgetId: editingLegendWidget.id, seriesId })}
          onClose={() => edit.setEditingLegend(null)}
        />
      )}
      {activeEditingCell && editingTable && (
        <TableCellInlineEditor
          key={`${activeEditingCell.widgetId}:${activeEditingCell.key}`}
          widget={editingTable}
          cellKey={activeEditingCell.key}
          zoom={zoom}
          onCommit={(config) => actions.updateWidget(editingTable.id, { config })}
          onMove={(key) => {
            if (!key) {
              edit.setEditingCell(null)
              return
            }
            actions.selectTableCell(editingTable.id, key)
            // Cells showing a tag are only selected: their value comes from the tag.
            // (Typing only changes text, so the bindings of `editingTable` are current.)
            edit.setEditingCell(
              isTableCellTextEditable(editingTable.config, editingTable.bindings, key, t)
                ? { widgetId: editingTable.id, key }
                : null,
            )
          }}
          onClose={() => edit.setEditingCell(null)}
        />
      )}
    </>
  )
}
