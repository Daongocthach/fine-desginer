import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Table2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import type { DesignerWidget, WidgetPatch } from '@/features/widgets/types'
import { TableGridEditorDialog } from './TableGridEditorDialog'

interface TagTableEditorProps {
  widget: DesignerWidget
  projectId?: string
  onChange: (patch: WidgetPatch) => void
}

/**
 * Sidebar entry of a status table: one button. Rows, columns, cells, tags,
 * paging and every table style live in the table editor dialog.
 */
export function TagTableEditor({ widget, projectId, onChange }: TagTableEditorProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        type="button"
        size="sm"
        className="h-8 w-full gap-1.5 rounded-lg text-[11px]"
        onClick={() => setOpen(true)}
      >
        <Table2 size={13} aria-hidden="true" /> {t('designer.tableGrid.open')}
      </Button>
      <TableGridEditorDialog
        open={open}
        onOpenChange={setOpen}
        widget={widget}
        projectId={projectId}
        onApply={onChange}
      />
    </>
  )
}
