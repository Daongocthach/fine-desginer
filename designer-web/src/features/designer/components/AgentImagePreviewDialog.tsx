import { useTranslation } from 'react-i18next'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'

export interface AgentImagePreview {
  src: string
  name: string
}

/** Full-size view of an image attached to an assistant message. */
export function AgentImagePreviewDialog({ image, onClose }: { image?: AgentImagePreview; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Dialog
      open={Boolean(image)}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="flex max-h-[92vh] w-[calc(100%-2rem)] max-w-5xl flex-col gap-3 rounded-md p-4">
        <DialogHeader>
          <DialogTitle className="truncate text-sm">{image?.name}</DialogTitle>
          <DialogDescription className="sr-only">{t('designer.agent.imagePreviewDescription')}</DialogDescription>
        </DialogHeader>
        {image && (
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-lg bg-muted/60">
            <img src={image.src} alt={image.name} className="max-h-[78vh] max-w-full object-contain" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
