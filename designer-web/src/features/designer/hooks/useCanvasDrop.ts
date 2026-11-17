import { useCallback, useEffect, useRef, type DragEvent, type RefObject } from 'react'
import type { TFunction } from 'i18next'
import type { DesignerWidget, WidgetCreateInput } from '@/features/widgets/types'
import { extractModelFiles } from '@/features/widgets/utils/model-3d.utils'
import { createWidgetId } from '@/features/widgets/utils/widget-model.utils'
import type { PalettePointerDrop } from '../components/DesignerSidebar'
import { DESIGNER_TAG_MIME, DESIGNER_WIDGET_MIME } from '../constants/palette.constants'
import type { DesignerScreen } from '../types'
import type { DesignerActions } from '../stores/designer.store'
import { bindTag, createWidgetFromTag, parseTagDragPayload, type TagSummary } from '../utils/binding.utils'
import { isContainerType } from '../utils/canvas-gesture.utils'
import {
  defaultConfig,
  placePaletteWidget,
  repeaterTemplateText,
  tagDropTarget,
  type WidgetDropPayload,
} from '../utils/canvas-drop.utils'
import { extractImageFiles, uploadAndCreateImageWidgets } from '../utils/designer-image.utils'
import { placeModelFiles } from '../utils/designer-model.utils'
import { topZIndex } from '../utils/widget-arrange.utils'

interface UseCanvasDropOptions {
  screen: DesignerScreen | null
  widgets: DesignerWidget[]
  selectedIds: string[]
  zoom: number
  snapToGrid: boolean
  gridSize: number
  actions: DesignerActions
  canvasRef: RefObject<HTMLDivElement | null>
  scrollportRef: RefObject<HTMLDivElement | null>
  tags?: readonly TagSummary[]
  palettePointerDrop?: PalettePointerDrop | null
  rememberWidgetType: (type: string) => void
  onWidgetSelect?: (widgetId: string) => void
  onSymbolInsert?: (symbolId: string, at: { x: number; y: number }) => void
  t: TFunction
}

/** Drops on the canvas: palette widgets, saved components, tags, images and 3D model files. */
export function useCanvasDrop({
  screen,
  widgets,
  selectedIds,
  zoom,
  snapToGrid,
  gridSize,
  actions,
  canvasRef,
  scrollportRef,
  tags,
  palettePointerDrop,
  rememberWidgetType,
  onWidgetSelect,
  onSymbolInsert,
  t,
}: UseCanvasDropOptions) {
  const processedPaletteDropRef = useRef<number | null>(null)

  /** Canvas point under a client point. */
  const toCanvasPoint = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect()
      return rect ? { x: (clientX - rect.left) / zoom, y: (clientY - rect.top) / zoom } : undefined
    },
    [canvasRef, zoom],
  )

  const insertPaletteWidget = useCallback(
    (payload: WidgetDropPayload, clientX: number, clientY: number) => {
      const canvas = canvasRef.current
      if (!payload.type || !screen || !canvas) return
      const rect = canvas.getBoundingClientRect()
      const clampedClientX = rect.width > 0 ? Math.max(rect.left, Math.min(rect.right, clientX)) : clientX
      const clampedClientY = rect.height > 0 ? Math.max(rect.top, Math.min(rect.bottom, clientY)) : clientY
      const centerX = (clampedClientX - rect.left) / zoom
      const centerY = (clampedClientY - rect.top) / zoom
      if (payload.symbolId) {
        onSymbolInsert?.(payload.symbolId, {
          x: Math.max(0, Math.min(screen.width, centerX)),
          y: Math.max(0, Math.min(screen.height, centerY)),
        })
        return
      }

      const type = payload.type
      const { parent, ...geometry } = placePaletteWidget({ ...payload, type }, centerX, centerY, {
        screen,
        widgets,
        snapToGrid,
        gridSize,
      })
      const zIndex = topZIndex(widgets)
      const isRepeater = type === 'REPEATER'
      const widget: WidgetCreateInput & { id: string } = {
        id: createWidgetId(),
        screenId: screen.id,
        type: type === 'circle' ? 'ELLIPSE' : type,
        name: payload.label || payload.name || type,
        parentWidgetId: parent?.id ?? null,
        ...geometry,
        // Always on top, so a widget dropped into a container sits above its parent.
        zIndex,
        visible: payload.defaultVisible ?? true,
        rotation: 0,
        // A repeater's single item cell is its whole frame, so its template is centred in the repeater.
        config: isRepeater
          ? { ...payload.defaultConfig, itemWidth: geometry.width, itemHeight: geometry.height }
          : (payload.defaultConfig ?? defaultConfig(type)),
      }
      // A repeater comes with its item template: one centred text widget in its cell.
      if (isRepeater) actions.addWidgets([widget, repeaterTemplateText(widget, zIndex + 1)])
      else actions.addWidget(widget)
      rememberWidgetType(type)
      onWidgetSelect?.('')
    },
    [
      actions,
      canvasRef,
      gridSize,
      onSymbolInsert,
      onWidgetSelect,
      rememberWidgetType,
      screen,
      snapToGrid,
      widgets,
      zoom,
    ],
  )

  /**
   * Client point where a clicked palette item lands: the center of the single
   * selected container, else the center of the visible part of the screen.
   */
  const insertionPoint = useCallback(() => {
    const canvas = canvasRef.current
    const scrollport = scrollportRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const selected = selectedIds.length === 1 ? widgets.find((widget) => widget.id === selectedIds[0]) : undefined
    if (selected && isContainerType(selected.type)) {
      return {
        clientX: rect.left + (selected.x + selected.width / 2) * zoom,
        clientY: rect.top + (selected.y + selected.height / 2) * zoom,
      }
    }
    if (!scrollport) {
      return { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }
    }
    const view = scrollport.getBoundingClientRect()
    const left = Math.max(rect.left, view.left)
    const right = Math.min(rect.right, view.right)
    const top = Math.max(rect.top, view.top)
    const bottom = Math.min(rect.bottom, view.bottom)
    if (right <= left || bottom <= top)
      return { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }
    return { clientX: (left + right) / 2, clientY: (top + bottom) / 2 }
  }, [canvasRef, scrollportRef, selectedIds, widgets, zoom])

  useEffect(() => {
    if (!palettePointerDrop || processedPaletteDropRef.current === palettePointerDrop.id) return
    processedPaletteDropRef.current = palettePointerDrop.id
    const point =
      palettePointerDrop.clientX === undefined || palettePointerDrop.clientY === undefined
        ? insertionPoint()
        : { clientX: palettePointerDrop.clientX, clientY: palettePointerDrop.clientY }
    if (point) insertPaletteWidget(palettePointerDrop.item, point.clientX, point.clientY)
  }, [insertPaletteWidget, insertionPoint, palettePointerDrop])

  /**
   * A tag dropped on a widget is bound to it; dropped on empty canvas it
   * creates a value display bound to the tag. Several tags create a column.
   */
  function dropTags(tagIds: string[], clientX: number, clientY: number) {
    const point = toCanvasPoint(clientX, clientY)
    if (!point || !screen) return
    const { x, y } = point
    const target = tagDropTarget(widgets, x, y)
    if (target && tagIds.length === 1) {
      actions.applyChanges({
        patches: [{ id: target.id, patch: { bindings: bindTag(target, tagIds[0]) } }],
        select: [target.id],
      })
      return
    }
    const byId = new Map((tags ?? []).map((tag) => [tag.id, tag]))
    const maxZ = Math.max(0, ...widgets.map((widget) => widget.zIndex))
    const created = tagIds.flatMap((tagId, index) => {
      const tag = byId.get(tagId)
      if (!tag) return []
      const widget = createWidgetFromTag(tag, screen.id, { x, y: y + index * 96 }, maxZ + index + 1)
      widget.x = Math.max(0, Math.min(screen.width - (widget.width ?? 0), widget.x ?? 0))
      widget.y = Math.max(0, Math.min(screen.height - (widget.height ?? 0), widget.y ?? 0))
      return [widget]
    })
    if (created.length) actions.applyChanges({ add: created })
  }

  function dropImageFiles(files: File[], clientX: number, clientY: number) {
    if (!screen || files.length === 0) return
    void uploadAndCreateImageWidgets({
      files,
      dropPoint: toCanvasPoint(clientX, clientY),
      screenId: screen.id,
      screenWidth: screen.width,
      screenHeight: screen.height,
      widgets,
      snapToGrid,
      gridSize,
      actions,
      t,
    })
  }

  // 3D files: dropped on a MODEL_3D widget they replace its model, elsewhere they create one.
  function dropModelFiles(files: File[], clientX: number, clientY: number) {
    const dropPoint = toCanvasPoint(clientX, clientY)
    if (!screen?.projectId || !dropPoint) return
    void placeModelFiles({
      files,
      dropPoint,
      projectId: screen.projectId,
      screenId: screen.id,
      screenWidth: screen.width,
      screenHeight: screen.height,
      widgets,
      actions,
      t,
    })
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    event.stopPropagation()
    const modelFiles = extractModelFiles(event.dataTransfer)
    if (modelFiles.length > 0) {
      dropModelFiles(modelFiles, event.clientX, event.clientY)
      return
    }
    const imageFiles = extractImageFiles(event.dataTransfer)
    if (imageFiles.length > 0) {
      dropImageFiles(imageFiles, event.clientX, event.clientY)
      return
    }
    const tagPayload = parseTagDragPayload(event.dataTransfer.getData(DESIGNER_TAG_MIME))
    if (tagPayload) {
      dropTags(tagPayload.tagIds, event.clientX, event.clientY)
      return
    }
    const raw = event.dataTransfer.getData(DESIGNER_WIDGET_MIME) || event.dataTransfer.getData('application/json')
    if (!raw) return
    try {
      insertPaletteWidget(JSON.parse(raw) as WidgetDropPayload, event.clientX, event.clientY)
    } catch {
      // Ignore unrelated drag payloads.
    }
  }

  return { handleDrop }
}
