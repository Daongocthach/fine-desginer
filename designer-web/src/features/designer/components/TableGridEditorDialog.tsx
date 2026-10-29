import type { DesignerWidget, WidgetPatch } from '@/features/widgets/types'
import { TableGridEditorBody } from './table-grid/TableGridEditorBody'

interface TableGridEditorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  widget: DesignerWidget
  projectId?: string
  /** Applies the edited table as one widget patch (one undo step). */
  onApply: (patch: WidgetPatch) => void
}

/**
 * Editor of a status table in one dialog: a spreadsheet of the cells (text or
 * tag per cell, paste from Excel, arrow / Enter / Tab navigation, drag a header
 * edge to size a column) under a toolbar of row / column actions, and a side
 * panel with the selected cell & column, the project's variables and the table
 * style. Edits stay in a draft with its own undo / redo until "Apply".
 */
export function TableGridEditorDialog({ open, onOpenChange, ...props }: TableGridEditorDialogProps) {
  return open ? <TableGridEditorBody {...props} onClose={() => onOpenChange(false)} /> : null
}
