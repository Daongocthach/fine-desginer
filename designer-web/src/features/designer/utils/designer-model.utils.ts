import { toast } from '@/common/components/ui/sonner'
import { uploadModelAsset } from '@/features/widgets/services/model-asset.service'
import type {
  DesignerWidget,
  ModelAsset,
  Model3DQuality,
  WidgetConfig,
  WidgetCreateInput,
  WidgetPatch,
} from '@/features/widgets/types'
import {
  isCadFileName,
  isModelFileName,
  modelConfigPatch,
  withoutPartBindings,
} from '@/features/widgets/utils/model-3d.utils'
import { useModelUploadStore } from '@/features/widgets/stores/model-upload.store'
import { getErrorMessage } from '@/services/api'
import { findDropContainer } from './designer-image.utils'
import { topZIndex } from './widget-arrange.utils'

type Translate = (key: string, options?: Record<string, unknown>) => string

/** Size of a MODEL_3D widget created by dropping a file (palette default). */
const MODEL_WIDGET_SIZE = { width: 480, height: 360 }

/** i18n key of the reason a file cannot be uploaded as a 3D model, or `undefined` when it can. */
export function modelFileProblem(file: File): string | undefined {
  if (!isModelFileName(file.name)) return 'designer.model3d.unsupported'
  return undefined
}

/** GLB, STL and OBJ open in the browser before upload; CAD files only after the server converts them. */
export function canPreviewModelFile(file: File): boolean {
  return isModelFileName(file.name) && !isCadFileName(file.name)
}

/** File size for people: KB below 1 MB, MB above. */
export function formatModelFileSize(bytes: number): string {
  const megabytes = bytes / (1024 * 1024)
  return megabytes < 1 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${megabytes.toFixed(1)} MB`
}

/**
 * Uploads one model file with a loading toast (CAD files say they are being
 * converted). Resolves with the asset, or `undefined` after showing the error.
 */
export async function uploadModelWithToast(
  projectId: string,
  file: File,
  t: Translate,
  quality: Model3DQuality = 'medium',
  upload: typeof uploadModelAsset = uploadModelAsset,
): Promise<ModelAsset | undefined> {
  const problem = modelFileProblem(file)
  if (problem) {
    toast.error(t(problem))
    return undefined
  }
  const cad = isCadFileName(file.name)
  const controller = new AbortController()
  const cancel = { label: t('common.cancel'), onClick: () => controller.abort() }
  const toastId = toast.loading(t(cad ? 'designer.model3d.converting' : 'designer.model3d.uploading'), { cancel })
  try {
    const asset = await upload(
      projectId,
      file,
      quality,
      (sent) => {
        const message =
          sent < 1
            ? t('designer.model3d.uploadingProgress', { percent: Math.round(sent * 100) })
            : t(cad ? 'designer.model3d.converting' : 'designer.model3d.uploading')
        toast.loading(message, { id: toastId, cancel })
      },
      controller.signal,
    )
    if (controller.signal.aborted) return undefined
    toast.success(t(cad ? 'designer.model3d.converted' : 'designer.model3d.uploaded', { name: file.name }), {
      id: toastId,
    })
    return asset
  } catch (error) {
    if (controller.signal.aborted) return undefined
    toast.error(getErrorMessage(error, t('designer.model3d.uploadFailed')), { id: toastId })
    return undefined
  } finally {
    if (controller.signal.aborted) toast.dismiss(toastId)
  }
}

/**
 * Uploads the model of one widget from its inspector. The upload state lives
 * in `useModelUploadStore`, not in the inspector: deselecting the widget does
 * not lose it, and `onUploaded` (bound to the widget id) still places the
 * model. Failures are shown inline when the widget is selected, and as a toast.
 */
export async function uploadWidgetModel({
  projectId,
  widgetId,
  file,
  quality,
  t,
  onUploaded,
  upload = uploadModelAsset,
}: {
  projectId: string
  widgetId: string
  file: File
  quality: Model3DQuality
  t: Translate
  onUploaded: (asset: ModelAsset) => void
  upload?: typeof uploadModelAsset
}): Promise<void> {
  const { setWidgetUpload } = useModelUploadStore.getState()
  const cad = isCadFileName(file.name)
  useModelUploadStore.getState().widgetUploads[widgetId]?.cancel?.()
  const controller = new AbortController()
  const cancel = () => {
    controller.abort()
    setWidgetUpload(widgetId, undefined)
  }
  setWidgetUpload(widgetId, { cad, cancel })
  try {
    const asset = await upload(
      projectId,
      file,
      quality,
      (progress) => {
        if (!controller.signal.aborted) setWidgetUpload(widgetId, { cad, progress, cancel })
      },
      controller.signal,
    )
    if (controller.signal.aborted) return
    setWidgetUpload(widgetId, undefined)
    onUploaded(asset)
    toast.success(t(asset.converted ? 'designer.model3d.converted' : 'designer.model3d.uploaded', { name: file.name }))
  } catch (error) {
    if (controller.signal.aborted) return
    const message = getErrorMessage(error, t('designer.model3d.uploadFailed'))
    setWidgetUpload(widgetId, { cad, error: message })
    toast.error(message)
  }
}

/** Topmost MODEL_3D widget under a canvas point. */
export function modelWidgetAt(widgets: readonly DesignerWidget[], point: { x: number; y: number }) {
  return [...widgets]
    .reverse()
    .find(
      (widget) =>
        widget.type.toUpperCase() === 'MODEL_3D' &&
        widget.visible !== false &&
        !widget.locked &&
        point.x >= widget.x &&
        point.x <= widget.x + widget.width &&
        point.y >= widget.y &&
        point.y <= widget.y + widget.height,
    )
}

export interface PlaceModelFilesParams {
  files: File[]
  dropPoint?: { x: number; y: number }
  projectId: string
  screenId: string
  screenWidth: number
  screenHeight: number
  widgets: readonly DesignerWidget[]
  actions: {
    addWidgets: (widgets: WidgetCreateInput[]) => void
    updateWidgetConfig: (id: string, patch: WidgetConfig) => void
    updateWidget: (id: string, patch: WidgetPatch) => void
  }
  t: Translate
  upload?: typeof uploadModelAsset
}

/**
 * Drop of 3D files on the canvas: a file dropped on a MODEL_3D widget replaces
 * its model; otherwise each file becomes a new MODEL_3D widget at the drop point.
 */
export async function placeModelFiles({
  files,
  dropPoint,
  projectId,
  screenId,
  screenWidth,
  screenHeight,
  widgets,
  actions,
  t,
  upload,
}: PlaceModelFilesParams): Promise<void> {
  const target = dropPoint ? modelWidgetAt(widgets, dropPoint) : undefined
  if (target && files.length === 1) {
    const asset = await uploadModelWithToast(projectId, files[0], t, 'medium', upload)
    if (!asset) return
    actions.updateWidgetConfig(target.id, modelConfigPatch(asset))
    // Part bindings name parts of the old model.
    const kept = withoutPartBindings(target.bindings)
    if (kept.length !== (target.bindings ?? []).length) actions.updateWidget(target.id, { bindings: kept })
    return
  }
  let zIndex = topZIndex(widgets)
  const created: WidgetCreateInput[] = []
  for (const [index, file] of files.entries()) {
    const asset = await uploadModelWithToast(projectId, file, t, 'medium', upload)
    if (!asset) continue
    const width = Math.min(MODEL_WIDGET_SIZE.width, screenWidth)
    const height = Math.min(MODEL_WIDGET_SIZE.height, screenHeight)
    const center = dropPoint ?? { x: screenWidth / 2, y: screenHeight / 2 }
    const offset = index * 24
    const geometry = {
      x: Math.round(Math.max(0, Math.min(screenWidth - width, center.x - width / 2 + offset))),
      y: Math.round(Math.max(0, Math.min(screenHeight - height, center.y - height / 2 + offset))),
      width,
      height,
    }
    zIndex += 1
    created.push({
      screenId,
      type: 'MODEL_3D',
      name: file.name,
      parentWidgetId: findDropContainer(widgets, geometry)?.id ?? null,
      ...geometry,
      zIndex,
      visible: true,
      rotation: 0,
      config: { showGrid: true, allowOrbit: true, background: 'transparent', ...modelConfigPatch(asset) },
    })
  }
  if (created.length) actions.addWidgets(created)
}
