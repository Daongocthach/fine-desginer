import { useTranslation } from 'react-i18next'
import { Dialog, DialogBar, DialogContent } from '@/common/components/ui/dialog'
import { RestApiWorkspace } from './RestApiWorkspace'
import { WORKSPACE_DIALOG_SIZE } from '@/common/components/ui/dialog-sizes'
import { cn } from '@/utils/cn'

export interface RestApiClientDialogProps {
  projectId: string
  canEdit: boolean
  initialFunctionId: string | null
  onClose: () => void
}

/** REST client shown full screen over the designer, the same way the code editor opens. */
export function RestApiClientDialog({ projectId, canEdit, initialFunctionId, onClose }: RestApiClientDialogProps) {
  const { t } = useTranslation()

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className={cn(
          WORKSPACE_DIALOG_SIZE,
          'flex flex-col gap-0 overflow-hidden rounded-xl border border-border bg-background p-0 text-foreground shadow-2xl duration-150',
        )}
      >
        <DialogBar title={t('restApi.dialogTitle')} onClose={onClose} />
        <div className="flex min-h-0 flex-1 flex-col p-3">
          <RestApiWorkspace projectId={projectId} canEdit={canEdit} initialFunctionId={initialFunctionId} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
