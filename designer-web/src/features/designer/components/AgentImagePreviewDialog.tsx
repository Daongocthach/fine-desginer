import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'

export interface AgentImagePreview {
  src: string
  name: string
}

/** Full-size view of an image attached to an assistant message. */
export function AgentImagePreviewDialog({ image, onClose }: { image?: AgentImagePreview; onClose: () => void }) {
  return (
    <Dialog
      open={Boolean(image)}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        className="flex max-h-[92vh] w-[calc(100%-2rem)] max-w-5xl flex-col gap-3"
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="truncate">{image?.name}</DialogTitle>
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
