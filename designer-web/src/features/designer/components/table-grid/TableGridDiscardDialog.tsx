import { Pencil, Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'

interface TableGridDiscardDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onDiscard: () => void
}

/** Asks before closing the editor with unapplied edits. */
export function TableGridDiscardDialog({ open, onOpenChange, onDiscard }: TableGridDiscardDialogProps) {
  const { t } = useTranslation()
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('designer.tableGrid.discardTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('designer.tableGrid.discardDescription')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel icon={<Pencil size={16} aria-hidden="true" />}>
            {t('designer.tableGrid.keepEditing')}
          </AlertDialogCancel>
          <AlertDialogAction onClick={onDiscard}>
            <Undo2 size={16} aria-hidden="true" />
            {t('designer.tableGrid.discard')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
