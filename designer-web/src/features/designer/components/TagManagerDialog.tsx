import { useTranslation } from 'react-i18next'
import { Dialog, DialogBar, DialogContent, DialogDescription } from '@/common/components/ui/dialog'
import { DesignerProvider } from '../stores/designer.store'
import { ProjectDataTab } from './sidebar/ProjectDataTab'
import { WORKSPACE_DIALOG_SIZE } from '@/common/components/ui/dialog-sizes'
import { cn } from '@/utils/cn'

interface TagManagerDialogProps {
  projectId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  attachedTagIds?: readonly string[]
  description?: string
  onPickTag: (tag: { id: string; name: string; unit?: string | null }) => void
}

/** Same paged tag manager for bindings and watch lists; row actions choose a tag. */
export function TagManagerDialog({
  projectId,
  open,
  onOpenChange,
  attachedTagIds,
  description,
  onPickTag,
}: TagManagerDialogProps) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className={cn(WORKSPACE_DIALOG_SIZE, 'flex flex-col gap-0 overflow-hidden p-0')}
      >
        <DialogBar title={t('designer.sidebar.tagManagerDialogTitle')} onClose={() => onOpenChange(false)} />
        <DialogDescription className="sr-only">
          {description ?? t('designer.sidebar.tagManagerDialogDescription')}
        </DialogDescription>
        <DesignerProvider key={projectId} initial={{}}>
          <div className="flex min-h-0 flex-1 flex-col">
            <ProjectDataTab projectId={projectId} onPickTag={onPickTag} attachedTagIds={attachedTagIds} />
          </div>
        </DesignerProvider>
      </DialogContent>
    </Dialog>
  )
}
