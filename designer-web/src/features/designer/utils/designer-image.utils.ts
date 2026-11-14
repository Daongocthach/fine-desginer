import { toast } from '@/common/components/ui/sonner'
import { uploadScreenImage } from '@/features/screens/services'
import type { DesignerWidget, WidgetCreateInput } from '@/features/widgets/types'
import { topZIndex } from './widget-arrange.utils'

const MAX_IMAGE_SIZE = 5 * 1024 * 1024 // 5 MB

export function isContainerType(type?: string): boolean {
  const normalized = (type ?? '').toUpperCase()
  return normalized === 'PANEL' || normalized === 'GROUP' || normalized === 'REPEATER'
}

/**
 * Topmost panel/group/repeater a dropped widget lands in: it fits inside, or its centre
 * is inside.
 */
export function findDropContainer(
  widgets: readonly DesignerWidget[],
  geometry: { x: number; y: number; width: number; height: number },
): DesignerWidget | undefined {
  const cx = geometry.x + geometry.width / 2
  const cy = geometry.y + geometry.height / 2
  return [...widgets]
    .reverse()
    .find(
      (widget) =>
        isContainerType(widget.type) &&
        ((geometry.x >= widget.x &&
          geometry.y >= widget.y &&
          geometry.x + geometry.width <= widget.x + widget.width &&
          geometry.y + geometry.height <= widget.y + widget.height) ||
          (cx >= widget.x && cx <= widget.x + widget.width && cy >= widget.y && cy <= widget.y + widget.height)),
    )
}

/**
 * Checks whether a file is an image based on its MIME type or file extension.
 */
export function isImageFile(file: { name?: string; type?: string }): boolean {
  if (file.type && file.type.startsWith('image/')) return true
  return /\.(png|jpe?g|webp|svg|gif|bmp|avif)$/i.test(file.name ?? '')
}

/**
 * Extracts image files from a drag-and-drop or clipboard DataTransfer payload.
 */
export function extractImageFiles(dataTransfer: DataTransfer | null | undefined): File[] {
  if (!dataTransfer) return []
  const files: File[] = []

  // Prefer transfer.files if present
  if (dataTransfer.files && dataTransfer.files.length > 0) {
    for (let i = 0; i < dataTransfer.files.length; i++) {
      const file = dataTransfer.files[i]
      if (isImageFile(file)) {
        files.push(file)
      }
    }
  }

  // Fallback to transfer.items (common for pasted clipboard screenshots)
  if (files.length === 0 && dataTransfer.items && dataTransfer.items.length > 0) {
    for (let i = 0; i < dataTransfer.items.length; i++) {
      const item = dataTransfer.items[i]
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          const extension = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'
          const name = file.name && file.name !== 'image.png' ? file.name : `image_${i + 1}.${extension}`
          files.push(new File([file], name, { type: file.type }))
        }
      }
    }
  }

  return files
}

/**
 * Reads natural image dimensions in browsers or falls back to a 16:9 box.
 */
export async function getImageDimensions(file: File): Promise<{ width: number; height: number }> {
  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file)
      const size = { width: bitmap.width, height: bitmap.height }
      bitmap.close()
      if (size.width > 0 && size.height > 0) return size
    }
  } catch {
    // createImageBitmap might not be supported or fail for specific formats; fall back to Image element.
  }

  if (typeof Image === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    return new Promise((resolve) => {
      let settled = false
      let url = ''
      const finish = (width: number, height: number) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (url) {
          try {
            URL.revokeObjectURL(url)
          } catch {
            // ignore
          }
        }
        resolve({ width, height })
      }

      // Safe timeout in case Image loading hangs (e.g. in test jsdom environment)
      const timer = setTimeout(() => finish(320, 180), 300)

      try {
        url = URL.createObjectURL(file)
        const img = new Image()
        img.onload = () => finish(img.naturalWidth || 320, img.naturalHeight || 180)
        img.onerror = () => finish(320, 180)
        img.src = url
      } catch {
        finish(320, 180)
      }
    })
  }

  return { width: 320, height: 180 }
}

export interface CalculateImageWidgetGeometryParams {
  naturalWidth: number
  naturalHeight: number
  targetPoint?: { x: number; y: number }
  screenWidth: number
  screenHeight: number
  snapToGrid?: boolean
  gridSize?: number
  offsetIndex?: number
  maxWidth?: number
  maxHeight?: number
}

/**
 * Calculates responsive width, height and canvas coordinates for the new Image widget.
 */
export function calculateImageWidgetGeometry({
  naturalWidth,
  naturalHeight,
  targetPoint,
  screenWidth,
  screenHeight,
  snapToGrid = false,
  gridSize = 10,
  offsetIndex = 0,
  maxWidth = Math.min(800, Math.max(320, Math.round(screenWidth * 0.75))),
  maxHeight = Math.min(600, Math.max(240, Math.round(screenHeight * 0.75))),
}: CalculateImageWidgetGeometryParams): { x: number; y: number; width: number; height: number } {
  const safeNatW = naturalWidth > 0 ? naturalWidth : 320
  const safeNatH = naturalHeight > 0 ? naturalHeight : 180

  let width = safeNatW
  let height = safeNatH

  // Scale down if larger than maximum bounds while strictly preserving aspect ratio
  if (width > maxWidth || height > maxHeight) {
    const scale = Math.min(maxWidth / width, maxHeight / height)
    width = Math.round(width * scale)
    height = Math.round(height * scale)
  }

  // Ensure minimum dimensions
  const minDim = 32
  if (width < minDim || height < minDim) {
    const scale = Math.max(minDim / width, minDim / height)
    width = Math.round(width * scale)
    height = Math.round(height * scale)
  }

  // Determine target center point
  const step = gridSize > 0 ? gridSize * 2 : 20
  let centerX = targetPoint ? targetPoint.x : screenWidth / 2
  let centerY = targetPoint ? targetPoint.y : screenHeight / 2

  if (offsetIndex > 0) {
    centerX += offsetIndex * step
    centerY += offsetIndex * step
  }

  let x = Math.round(centerX - width / 2)
  let y = Math.round(centerY - height / 2)

  if (snapToGrid && gridSize > 0) {
    x = Math.round(x / gridSize) * gridSize
    y = Math.round(y / gridSize) * gridSize
  }

  // Constrain within screen bounds
  const maxX = Math.max(0, screenWidth - width)
  const maxY = Math.max(0, screenHeight - height)
  x = Math.max(0, Math.min(maxX, x))
  y = Math.max(0, Math.min(maxY, y))

  return { x, y, width, height }
}

/**
 * Converts non-standard images (SVG, BMP, GIF) to PNG before uploading,
 * ensuring backend sharp processing succeeds. JPEG, PNG and WebP are untouched.
 */
export async function normalizeImageForUpload(file: File): Promise<File> {
  if (file.type === 'image/jpeg' || file.type === 'image/png' || file.type === 'image/webp') {
    return file
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return file
  }

  try {
    const img = new Image()
    let url = ''
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), 500)
      url = URL.createObjectURL(file)
      img.onload = () => {
        clearTimeout(timer)
        resolve()
      }
      img.onerror = () => {
        clearTimeout(timer)
        reject()
      }
      img.src = url
    })
    if (url) URL.revokeObjectURL(url)

    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth || 300
    canvas.height = img.naturalHeight || 300
    const ctx = canvas.getContext('2d')
    if (!ctx) return file

    ctx.drawImage(img, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) return file

    const baseName = file.name.replace(/\.[^/.]+$/, '') || 'image'
    return new File([blob], `${baseName}.png`, { type: 'image/png' })
  } catch {
    return file
  }
}

export interface UploadAndCreateImageWidgetsParams {
  files: File[]
  dropPoint?: { x: number; y: number }
  screenId: string
  screenWidth: number
  screenHeight: number
  widgets: readonly DesignerWidget[]
  snapToGrid?: boolean
  gridSize?: number
  actions: {
    addWidgets: (widgets: WidgetCreateInput[]) => void
  }
  uploadFn?: (screenId: string, file: File) => Promise<{ url: string }>
  t: (key: string, options?: Record<string, unknown>) => string
}

/**
 * Uploads image files to the server and automatically creates an IMAGE widget
 * for each file using the file's original name.
 */
export async function uploadAndCreateImageWidgets({
  files,
  dropPoint,
  screenId,
  screenWidth,
  screenHeight,
  widgets,
  snapToGrid = false,
  gridSize = 10,
  actions,
  uploadFn = uploadScreenImage,
  t,
}: UploadAndCreateImageWidgetsParams): Promise<boolean> {
  const imageFiles = files.filter(isImageFile)
  if (imageFiles.length === 0) return false

  // Validate file sizes (limit 5 MB)
  const oversized = imageFiles.find((file) => file.size > MAX_IMAGE_SIZE)
  if (oversized) {
    toast.error(t('designer.properties.imageTooLarge'))
    return false
  }

  const toastId = toast.loading(t('designer.properties.uploadingImage'))

  try {
    const createdWidgets: WidgetCreateInput[] = []
    let currentZ = topZIndex(widgets)

    for (let index = 0; index < imageFiles.length; index++) {
      const rawFile = imageFiles[index]
      const fileToUpload = await normalizeImageForUpload(rawFile)
      const uploadResult = await uploadFn(screenId, fileToUpload)

      const dimensions = await getImageDimensions(rawFile)
      const geometry = calculateImageWidgetGeometry({
        naturalWidth: dimensions.width,
        naturalHeight: dimensions.height,
        targetPoint: dropPoint,
        screenWidth,
        screenHeight,
        snapToGrid,
        gridSize,
        offsetIndex: index,
      })

      const parent = findDropContainer(widgets, geometry)

      currentZ += 1
      createdWidgets.push({
        screenId,
        type: 'IMAGE',
        name: rawFile.name || t('designer.palette.items.IMAGE'),
        parentWidgetId: parent?.id ?? null,
        x: geometry.x,
        y: geometry.y,
        width: geometry.width,
        height: geometry.height,
        zIndex: currentZ,
        visible: true,
        rotation: 0,
        config: {
          src: uploadResult.url,
          objectFit: 'contain',
        },
      })
    }

    if (createdWidgets.length > 0) {
      actions.addWidgets(createdWidgets)
      toast.dismiss(toastId)
      if (createdWidgets.length === 1) {
        toast.success(t('designer.properties.imageWidgetCreated', { name: createdWidgets[0].name }))
      } else {
        toast.success(t('designer.properties.imageUploadSuccess'))
      }
      return true
    }
  } catch (error) {
    toast.dismiss(toastId)
    toast.error(error instanceof Error ? error.message : t('designer.properties.uploadImageFailed'))
  }

  return false
}
