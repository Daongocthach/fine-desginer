import { useTranslation } from 'react-i18next'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/common/components/ui/dialog'
import { DesignerProvider } from '../stores/designer.store'
import { ProjectDataTab } from './sidebar/ProjectDataTab'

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
        className="flex h-[min(820px,calc(100dvh-32px))] w-[min(1240px,calc(100vw-32px))] max-w-none flex-col gap-0 overflow-hidden rounded-2xl p-0"
      >
        <DialogTitle className="sr-only">{t('designer.sidebar.tagManagerDialogTitle')}</DialogTitle>
        <DialogDescription
          className={description ? 'shrink-0 border-b border-border px-6 py-2 text-xs text-primary' : 'sr-only'}
        >
          {description ?? t('designer.sidebar.tagManagerDialogDescription')}
        </DialogDescription>
        <DesignerProvider key={projectId} initial={{}}>
          <ProjectDataTab
            projectId={projectId}
            onPickTag={onPickTag}
            attachedTagIds={attachedTagIds}
            onClose={() => onOpenChange(false)}
          />
        </DesignerProvider>
      </DialogContent>
    </Dialog>
  )
}
