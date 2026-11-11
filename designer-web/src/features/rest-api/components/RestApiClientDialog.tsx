import { useTranslation } from 'react-i18next'
import { Dialog, DialogBar, DialogContent } from '@/common/components/ui/dialog'
import { RestApiWorkspace } from './RestApiWorkspace'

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
        className="fixed left-0 top-0 z-50 flex h-screen w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-background p-0 text-foreground shadow-none duration-150 max-h-none"
      >
        <DialogBar title={t('restApi.dialogTitle')} onClose={onClose} />
        <div className="flex min-h-0 flex-1 flex-col p-3">
          <RestApiWorkspace projectId={projectId} canEdit={canEdit} initialFunctionId={initialFunctionId} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
