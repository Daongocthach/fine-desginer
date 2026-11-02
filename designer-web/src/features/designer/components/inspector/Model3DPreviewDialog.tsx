import { Upload } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { Spinner } from '@/common/components/ui/spinner'
import type { Model3DPart } from '@/features/widgets/types'
import { model3DSettings, modelFormatOf } from '@/features/widgets/utils/model-3d.utils'
import { formatModelFileSize } from '../../utils/designer-model.utils'

// three.js is large: it loads with the first preview, as on the canvas.
const Model3DViewport = lazy(() =>
  import('@/features/widgets/components/model-3d/Model3DViewport').then((module) => ({
    default: module.Model3DViewport,
  })),
)

interface Model3DPreviewDialogProps {
  /** The picked file and its blob URL; the dialog is closed while unset. */
  preview: { file: File; url: string } | null
  onCancel: () => void
  onConfirm: (file: File) => void
}

/** Shows a GLB, STL or OBJ file in the browser before it is uploaded to the project. */
export function Model3DPreviewDialog({ preview, onCancel, onConfirm }: Model3DPreviewDialogProps) {
  const { t } = useTranslation()
  const [parts, setParts] = useState<{ url: string; count: number } | null>(null)
  const file = preview?.file
  const format = file ? modelFormatOf(file.name) : 'glb'
  const settings = model3DSettings({
    modelUrl: preview?.url ?? '',
    modelName: file?.name ?? '',
    modelFormat: format,
    showGrid: true,
  })
  const partCount = parts && parts.url === preview?.url ? parts.count : undefined

  return (
    <Dialog open={Boolean(preview)} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('designer.model3d.previewTitle')}</DialogTitle>
          <DialogDescription className="sr-only">{t('designer.model3d.previewHint')}</DialogDescription>
        </DialogHeader>
        <div className="h-[min(60vh,480px)] overflow-hidden rounded-lg border border-border bg-muted/30">
          {preview && (
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Spinner className="size-4" />
                  {t('widgets.model3d.loading')}
                </div>
              }
            >
              <Model3DViewport
                url={preview.url}
                settings={settings}
                interactive
                onPartsChange={(tree: Model3DPart[]) => setParts({ url: preview.url, count: countParts(tree) })}
              />
            </Suspense>
          )}
        </div>
        {file && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="min-w-0 truncate font-medium text-foreground">{file.name}</span>
            <Badge variant="secondary">{format.toUpperCase()}</Badge>
            <span>{formatModelFileSize(file.size)}</span>
            {partCount !== undefined && partCount > 0 && (
              <span>{t('designer.model3d.previewParts', { count: partCount })}</span>
            )}
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button type="button" className="gap-1.5" disabled={!file} onClick={() => file && onConfirm(file)}>
            <Upload size={14} />
            {t('designer.model3d.previewUpload')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function countParts(tree: readonly Model3DPart[]): number {
  return tree.reduce((sum, part) => sum + 1 + countParts(part.children), 0)
}
