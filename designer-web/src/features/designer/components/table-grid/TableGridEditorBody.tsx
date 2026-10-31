import { useTranslation } from 'react-i18next'
import { Check, Keyboard, Table2 } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { DesignerWidget, WidgetPatch } from '@/features/widgets/types'
import { useTableGridEditor } from '../../hooks/useTableGridEditor'
import { TableGridDiscardDialog } from './TableGridDiscardDialog'
import { TableGridSidePanel } from './TableGridSidePanel'
import { TableGridTable } from './TableGridTable'
import { TableGridToolbar } from './TableGridToolbar'

interface TableGridEditorBodyProps {
  widget: DesignerWidget
  projectId?: string
  /** Applies the edited table as one widget patch (one undo step). */
  onApply: (patch: WidgetPatch) => void
  onClose: () => void
}

/** The open table grid editor: header, toolbar + grid, side panel and footer. */
export function TableGridEditorBody({ widget, projectId, onApply, onClose }: TableGridEditorBodyProps) {
  const { t } = useTranslation()
  const editor = useTableGridEditor({ widget, projectId, onApply, onClose })
  const { focus } = editor
  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) editor.requestClose()
        }}
      >
        <DialogContent
          aria-describedby={undefined}
          onKeyDown={editor.keyboard.handleShortcut}
          onOpenAutoFocus={(event) => {
            // Start in the selected cell, ready to type, rather than on the first toolbar button.
            event.preventDefault()
            editor.focusCell(focus.row, focus.column)
          }}
          className="flex h-[90vh] w-[min(1280px,96vw)] max-w-none flex-col gap-0 overflow-hidden p-0"
        >
          <DialogHeader className="flex-row items-center gap-3 space-y-0 border-b border-border px-5 py-3 pr-14">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
            >
              <Table2 size={16} />
            </span>
            <DialogTitle className="min-w-0 flex-1 truncate text-base">{t('designer.tableGrid.title')}</DialogTitle>
            {editor.draft.dirty && (
              <Badge variant="warning" shape="pill" className="shrink-0 px-2.5 text-2xs">
                {t('designer.tableGrid.unsaved')}
              </Badge>
            )}
          </DialogHeader>

          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px]">
            <section className="flex min-h-0 min-w-0 flex-col gap-2.5 bg-muted/40 p-4">
              <TableGridToolbar editor={editor} />
              <TableGridTable editor={editor} />
              {editor.pasteNotice && (
                <p role="alert" className="text-xs text-destructive">
                  {t('designer.tableGrid.pasteLimit')}
                </p>
              )}
              <p className="flex items-start gap-1.5 text-2xs leading-snug text-muted-foreground">
                <Keyboard size={13} aria-hidden="true" className="mt-px shrink-0" />
                <span>{t('designer.tableGrid.shortcuts')}</span>
              </p>
            </section>
            <TableGridSidePanel editor={editor} projectId={projectId} />
          </div>

          <DialogFooter className="items-center gap-2 border-t border-border px-5 py-3">
            <Button type="button" variant="outline" onClick={editor.requestClose}>
              {t('common.cancel')}
            </Button>
            <SimpleTooltip content="Ctrl+Enter">
              <Button type="button" onClick={editor.apply}>
                <Check size={14} aria-hidden="true" />
                {t('designer.tableGrid.apply')}
              </Button>
            </SimpleTooltip>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <TableGridDiscardDialog open={editor.confirmClose} onOpenChange={editor.setConfirmClose} onDiscard={onClose} />
    </>
  )
}
