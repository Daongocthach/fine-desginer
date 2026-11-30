import { Check, Trash2, TriangleAlert } from 'lucide-react'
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
import { buttonVariants } from '@/common/components/ui/button'
import { useConfirmStore } from './confirm.store'

/** Renders the pending `confirmDialog()` request, one at a time. Mount once at the app root. */
export function ConfirmDialogHost() {
  const { t } = useTranslation()
  const current = useConfirmStore((state) => state.queue[0])
  const settle = useConfirmStore((state) => state.settle)

  return (
    <AlertDialog
      open={Boolean(current)}
      onOpenChange={(open) => {
        if (!open && current) settle(current.id, false)
      }}
    >
      {current && (
        <AlertDialogContent key={current.id} className="max-w-[calc(100%-2rem)] sm:max-w-md">
          <AlertDialogHeader>
            <div className="mb-1 flex items-center gap-2.5">
              <span
                className={
                  current.destructive || current.alert
                    ? 'flex shrink-0 items-center justify-center rounded-md bg-destructive/10 p-2 text-destructive'
                    : 'flex shrink-0 items-center justify-center rounded-md bg-primary/10 p-2 text-primary'
                }
              >
                <TriangleAlert size={20} aria-hidden="true" />
              </span>
              <AlertDialogTitle>
                {current.title ?? (current.alert ? t('common.error') : t('common.confirm'))}
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="whitespace-pre-line">{current.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            {!current.alert && <AlertDialogCancel>{current.cancelLabel ?? t('common.cancel')}</AlertDialogCancel>}
            <AlertDialogAction
              className={current.destructive ? buttonVariants({ variant: 'destructive' }) : undefined}
              onClick={(event) => {
                event.preventDefault()
                settle(current.id, true)
              }}
            >
              {current.destructive && !current.alert ? (
                <Trash2 size={16} aria-hidden="true" />
              ) : (
                <Check size={16} aria-hidden="true" />
              )}
              {current.confirmLabel ?? (current.alert ? t('common.ok') : t('common.confirm'))}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  )
}
