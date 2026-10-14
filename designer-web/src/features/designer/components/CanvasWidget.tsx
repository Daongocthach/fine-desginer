import { memo, useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { RotateCw } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import type { ProjectLanguage } from '@/features/projects/types'
import type { TagValueSnapshot } from '@/features/tags/types'
import { WidgetRenderer } from '@/features/widgets/components/WidgetRenderer'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import { sameBoundTagValues } from '@/features/widgets/utils/binding-values.utils'

import { calculateRotationSnap, type RotationGuide } from '../utils/smart-guides.utils'

import { widgetResizeRules, type ResizeHandle } from '../utils/widget-resize.utils'

export type { ResizeHandle }

export const RESIZE_HANDLES: Array<{
  direction: ResizeHandle
  labelKey: string
  className: string
  cursor: string
}> = [
  {
    direction: 'nw',
    labelKey: 'designer.canvas.resizeHandle.topLeft',
    className: 'left-0 top-0 -translate-x-1/2 -translate-y-1/2',
    cursor: 'nwse-resize',
  },
  {
    direction: 'n',
    labelKey: 'designer.canvas.resizeHandle.top',
    className: 'left-1/2 top-0 -translate-x-1/2 -translate-y-1/2',
    cursor: 'ns-resize',
  },
  {
    direction: 'ne',
    labelKey: 'designer.canvas.resizeHandle.topRight',
    className: 'right-0 top-0 translate-x-1/2 -translate-y-1/2',
    cursor: 'nesw-resize',
  },
  {
    direction: 'e',
    labelKey: 'designer.canvas.resizeHandle.right',
    className: 'right-0 top-1/2 translate-x-1/2 -translate-y-1/2',
    cursor: 'ew-resize',
  },
  {
    direction: 'se',
    labelKey: 'designer.canvas.resizeHandle.bottomRight',
    className: 'bottom-0 right-0 translate-x-1/2 translate-y-1/2',
    cursor: 'nwse-resize',
  },
  {
    direction: 's',
    labelKey: 'designer.canvas.resizeHandle.bottom',
    className: 'bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2',
    cursor: 'ns-resize',
  },
  {
    direction: 'sw',
    labelKey: 'designer.canvas.resizeHandle.bottomLeft',
    className: 'bottom-0 left-0 -translate-x-1/2 translate-y-1/2',
    cursor: 'nesw-resize',
  },
  {
    direction: 'w',
    labelKey: 'designer.canvas.resizeHandle.left',
    className: 'left-0 top-1/2 -translate-x-1/2 -translate-y-1/2',
    cursor: 'ew-resize',
  },
]

export interface CanvasWidgetProps {
  widget: DesignerWidget
  /** What the renderer shows; popups are always shown on the canvas. */
  renderedWidget: DesignerWidget
  zoom?: number
  zIndex: number
  selected: boolean
  /** Key of the table cell selected inside this widget (each cell is a Text widget). */
  selectedCellKey?: string
  editing: boolean
  /** Double-click focused mode, allowing moving/resizing or container marquee selection. */
  focused?: boolean
  /** Double-click focused container mode, allowing marquee drag across inner widgets. */
  focusedContainer?: boolean
  /** Hand tool: the wrapper inherits the grab cursor of the viewport. */
  handActive: boolean
  values: TagValueSnapshot
  projectId?: string
  runtime: boolean
  locale?: string
  projectLanguages?: ProjectLanguage[]
  onLocaleChange?: (locale: string) => void
  /** The handlers below must keep their identity (see `useStableCallback`), or every widget re-renders. */
  onWidgetPointerDown: (event: ReactPointerEvent<HTMLDivElement>, widget: DesignerWidget) => void
  onResizeStart: (event: ReactPointerEvent, widget: DesignerWidget, handle: ResizeHandle) => void
  onContextMenu: (event: ReactMouseEvent, widgetId: string) => void
  onDoubleClick: (event: ReactMouseEvent, widget: DesignerWidget) => void
  onHoverChange: (widgetId: string, hovered: boolean) => void
  onInlineTextChange: (widgetId: string, text: string) => void
  onInlineConfigChange?: (widgetId: string, patch: WidgetConfig) => void
  onInlineEditEnd: () => void
  /** Commits a rotation gesture of the rotate handle (degrees, clockwise). */
  onRotateCommit?: (widgetId: string, rotation: number) => void
  /** Broadcasts active rotation guide during rotation gesture */
  onRotateGuideChange?: (guideState: { guide: RotationGuide; cx: number; cy: number; radius: number } | null) => void
  /**
   * Skip rendering work while the widget is outside the viewport
   * (`content-visibility: auto`). Used on screens with many widgets.
   */
  cull?: boolean
  /** Whether to show individual resize handles (defaults to true; false when multiple widgets are selected). */
  showResizeHandles?: boolean
}

function CanvasWidgetComponent({
  widget,
  renderedWidget,
  zIndex,
  selected,
  selectedCellKey,
  editing,
  focused = false,
  focusedContainer = false,
  handActive,
  zoom = 1,
  values,
  projectId,
  runtime,
  locale,
  projectLanguages,
  onLocaleChange,
  onWidgetPointerDown,
  onResizeStart,
  onContextMenu,
  onDoubleClick,
  onHoverChange,
  onInlineTextChange,
  onInlineConfigChange,
  onInlineEditEnd,
  onRotateCommit,
  onRotateGuideChange,
  cull = false,
  showResizeHandles = true,
}: CanvasWidgetProps) {
  const { t } = useTranslation()
  const popupWidget = widget.type.toUpperCase() === 'POPUP'
  const resizeRules = widgetResizeRules(widget)
  const isContainerWidget =
    widget.type.toUpperCase() === 'GROUP' ||
    widget.type.toUpperCase() === 'FRAME' ||
    widget.type.toUpperCase() === 'PANEL' ||
    widget.type.toUpperCase() === 'CONTAINER' ||
    widget.type.toUpperCase() === 'POPUP'
  const isFocused = Boolean(focused || focusedContainer)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const rotationRef = useRef<{
    pointerId: number
    cx: number
    cy: number
    startAngle: number
    current: number
    radius: number
  } | null>(null)

  // The rotate gesture writes the wrapper transform directly and commits once on release.
  const beginRotate = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !wrapperRef.current) return
    event.preventDefault()
    event.stopPropagation()
    const rect = wrapperRef.current.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const radius = Math.hypot(rect.width, rect.height) / 2
    event.currentTarget.setPointerCapture(event.pointerId)
    rotationRef.current = {
      pointerId: event.pointerId,
      cx,
      cy,
      startAngle: Math.atan2(event.clientY - cy, event.clientX - cx) - (widget.rotation * Math.PI) / 180,
      current: widget.rotation,
      radius,
    }
  }
  const moveRotate = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const gesture = rotationRef.current
    if (!gesture || gesture.pointerId !== event.pointerId || !wrapperRef.current) return
    const rawRad = Math.atan2(event.clientY - gesture.cy, event.clientX - gesture.cx) - gesture.startAngle
    const rawDeg = (rawRad * 180) / Math.PI
    const snapResult = calculateRotationSnap({
      rawAngle: rawDeg,
      shiftKey: event.shiftKey,
    })
    const degrees = snapResult.rotation
    gesture.current = degrees
    wrapperRef.current.style.transform = `rotate(${degrees}deg)`

    if (onRotateGuideChange) {
      if (snapResult.guide) {
        // Calculate canvas center coordinates from widget props
        const canvasCx = widget.x + widget.width / 2
        const canvasCy = widget.y + widget.height / 2
        onRotateGuideChange({
          guide: snapResult.guide,
          cx: canvasCx,
          cy: canvasCy,
          radius: gesture.radius,
        })
      } else {
        onRotateGuideChange(null)
      }
    }
  }
  const endRotate = (event: ReactPointerEvent<HTMLButtonElement>, cancelled = false) => {
    const gesture = rotationRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    rotationRef.current = null
    onRotateGuideChange?.(null)
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId)
    if (cancelled || gesture.current === widget.rotation) {
      if (wrapperRef.current) wrapperRef.current.style.transform = `rotate(${widget.rotation}deg)`
      return
    }
    onRotateCommit?.(widget.id, gesture.current)
  }

  return (
    <div
      ref={wrapperRef}
      // Drag and resize write this wrapper's geometry directly (see Interaction.elements).
      data-widget-id={widget.id}
      onPointerDown={(event) => onWidgetPointerDown(event, widget)}
      onContextMenu={(event) => onContextMenu(event, widget.id)}
      onDoubleClick={(event) => onDoubleClick(event, widget)}
      // Hover only feeds the Alt distance guides; touch taps would re-render the canvas for nothing.
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') onHoverChange(widget.id, true)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') onHoverChange(widget.id, false)
      }}
      onClick={(event) => event.stopPropagation()}
      style={{
        position: 'absolute',
        left: widget.x,
        top: widget.y,
        width: widget.width,
        height: widget.height,
        transform: `rotate(${popupWidget ? 0 : widget.rotation}deg)`,
        zIndex,
        cursor: handActive ? 'inherit' : widget.locked ? 'not-allowed' : isFocused || selected ? 'move' : 'default',
        contentVisibility: cull && !selected ? 'auto' : undefined,
      }}
      className={
        isFocused
          ? isContainerWidget
            ? 'outline outline-2 outline-dashed outline-primary ring-2 ring-primary/20'
            : 'outline outline-2 outline-primary ring-2 ring-primary/20'
          : selected
            ? selectedCellKey
              ? // The table stays marked (dashed) while one of its cells is the edited object.
                'outline outline-1 outline-dashed outline-primary/70'
              : 'outline outline-2 outline-primary'
            : 'hover:outline hover:outline-1 hover:outline-primary/60'
      }
    >
      {isFocused && isContainerWidget && (
        <span className="pointer-events-none absolute -top-5 left-0 z-30 rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground shadow-sm">
          {widget.name || widget.type}
        </span>
      )}
      {selectedCellKey && (
        <style>{`[data-widget-id="${widget.id}"] [data-table-cell="${selectedCellKey}"]{outline:2px solid var(--primary);outline-offset:-2px;background-color:color-mix(in srgb, var(--primary) 8%, transparent)}`}</style>
      )}
      {editing ? (
        <input
          data-inline-text-edit="true"
          autoFocus
          value={typeof widget.config.text === 'string' ? widget.config.text : ''}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => onInlineTextChange(widget.id, event.target.value)}
          onBlur={onInlineEditEnd}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === 'Escape') {
              event.preventDefault()
              onInlineEditEnd()
              return
            }
            const isMod = event.ctrlKey || event.metaKey
            if (isMod) {
              const key = event.key.toLowerCase()
              const shift = event.shiftKey
              const alt = event.altKey

              // 1. Font Size: Ctrl/Cmd + (+/=) or (-/_) or Ctrl/Cmd + Shift + >/< or [/]
              const isPlus =
                event.key === '=' ||
                event.key === '+' ||
                event.code === 'Equal' ||
                event.code === 'NumpadAdd' ||
                (shift && (event.key === '>' || event.key === '.')) ||
                (!shift && (event.key === ']' || event.code === 'BracketRight'))
              const isMinus =
                event.key === '-' ||
                event.key === '_' ||
                event.code === 'Minus' ||
                event.code === 'NumpadSubtract' ||
                (shift && (event.key === '<' || event.key === ',')) ||
                (!shift && (event.key === '[' || event.code === 'BracketLeft'))

              if (isPlus && !alt) {
                event.preventDefault()
                const currentSize =
                  typeof widget.config.fontSize === 'number' && Number.isFinite(widget.config.fontSize)
                    ? widget.config.fontSize
                    : 16
                const delta = shift && (event.key === '+' || event.key === '=') ? 4 : 2
                const nextSize = Math.min(400, Math.max(6, Math.round(currentSize + delta)))
                onInlineConfigChange?.(widget.id, { fontSize: nextSize })
                return
              }

              if (isMinus && !alt) {
                event.preventDefault()
                const currentSize =
                  typeof widget.config.fontSize === 'number' && Number.isFinite(widget.config.fontSize)
                    ? widget.config.fontSize
                    : 16
                const delta = shift && (event.key === '-' || event.key === '_') ? 4 : 2
                const nextSize = Math.min(400, Math.max(6, Math.round(currentSize - delta)))
                onInlineConfigChange?.(widget.id, { fontSize: nextSize })
                return
              }

              if (!alt) {
                if (!shift) {
                  // Ctrl/Cmd + B: Bold
                  if (key === 'b') {
                    event.preventDefault()
                    const isButtonType =
                      widget.type.toUpperCase() === 'BUTTON' || widget.type.toUpperCase() === 'PUSH_BUTTON'
                    const isBold =
                      typeof widget.config.fontWeight === 'number' ? widget.config.fontWeight >= 600 : isButtonType
                    const nextWeight = isBold ? 400 : 700
                    onInlineConfigChange?.(widget.id, { fontWeight: nextWeight })
                    return
                  }
                  // Ctrl/Cmd + I: Italic
                  if (key === 'i') {
                    event.preventDefault()
                    const isItalic = widget.config.fontStyle === 'italic'
                    onInlineConfigChange?.(widget.id, { fontStyle: isItalic ? 'normal' : 'italic' })
                    return
                  }
                  // Ctrl/Cmd + U: Underline
                  if (key === 'u') {
                    event.preventDefault()
                    const isUnderline =
                      typeof widget.config.textDecoration === 'string'
                        ? widget.config.textDecoration.includes('underline')
                        : widget.config.underline === true
                    const isLineThrough =
                      typeof widget.config.textDecoration === 'string'
                        ? widget.config.textDecoration.includes('line-through')
                        : widget.config.strikethrough === true || widget.config.strike === true
                    const nextUnderline = !isUnderline
                    const parts = [nextUnderline && 'underline', isLineThrough && 'line-through'].filter(Boolean)
                    onInlineConfigChange?.(widget.id, {
                      textDecoration: parts.length > 0 ? parts.join(' ') : 'none',
                      underline: nextUnderline,
                    })
                    return
                  }
                } else {
                  // Ctrl/Cmd + Shift + X: Strikethrough (Gạch ngang)
                  if (key === 'x') {
                    event.preventDefault()
                    const isUnderline =
                      typeof widget.config.textDecoration === 'string'
                        ? widget.config.textDecoration.includes('underline')
                        : widget.config.underline === true
                    const isLineThrough =
                      typeof widget.config.textDecoration === 'string'
                        ? widget.config.textDecoration.includes('line-through')
                        : widget.config.strikethrough === true || widget.config.strike === true
                    const nextLineThrough = !isLineThrough
                    const parts = [isUnderline && 'underline', nextLineThrough && 'line-through'].filter(Boolean)
                    onInlineConfigChange?.(widget.id, {
                      textDecoration: parts.length > 0 ? parts.join(' ') : 'none',
                      strikethrough: nextLineThrough,
                    })
                    return
                  }
                  // Ctrl/Cmd + Shift + L: Căn trái
                  if (key === 'l') {
                    event.preventDefault()
                    onInlineConfigChange?.(widget.id, { align: 'left' })
                    return
                  }
                  // Ctrl/Cmd + Shift + E or C: Căn giữa
                  if (key === 'e' || key === 'c') {
                    event.preventDefault()
                    onInlineConfigChange?.(widget.id, { align: 'center' })
                    return
                  }
                  // Ctrl/Cmd + Shift + R: Căn phải
                  if (key === 'r') {
                    event.preventDefault()
                    onInlineConfigChange?.(widget.id, { align: 'right' })
                    return
                  }
                  // Ctrl/Cmd + Shift + T: Căn trên
                  if (key === 't') {
                    event.preventDefault()
                    onInlineConfigChange?.(widget.id, { verticalAlign: 'top' })
                    return
                  }
                  // Ctrl/Cmd + Shift + M: Căn giữa dọc
                  if (key === 'm') {
                    event.preventDefault()
                    onInlineConfigChange?.(widget.id, { verticalAlign: 'middle' })
                    return
                  }
                  // Ctrl/Cmd + Shift + J: Căn dưới
                  if (key === 'j') {
                    event.preventDefault()
                    onInlineConfigChange?.(widget.id, { verticalAlign: 'bottom' })
                    return
                  }
                  // Ctrl/Cmd + Shift + W: Tự xuống dòng (Wrap)
                  if (key === 'w') {
                    event.preventDefault()
                    const currentWrap = typeof widget.config.wrap === 'boolean' ? widget.config.wrap : true
                    onInlineConfigChange?.(widget.id, { wrap: !currentWrap })
                    return
                  }
                  // Ctrl/Cmd + Shift + O: Chữ bị tràn (Ellipsis)
                  if (key === 'o') {
                    event.preventDefault()
                    const isEllipsis = widget.config.textOverflow === 'ellipsis'
                    onInlineConfigChange?.(widget.id, { textOverflow: isEllipsis ? 'clip' : 'ellipsis' })
                    return
                  }
                  // Ctrl/Cmd + Shift + K: Chuyển hoa / thường
                  if (key === 'k') {
                    event.preventDefault()
                    const currentText = typeof widget.config.text === 'string' ? widget.config.text : ''
                    const isUpper =
                      currentText === currentText.toUpperCase() && currentText !== currentText.toLowerCase()
                    const nextText = isUpper ? currentText.toLowerCase() : currentText.toUpperCase()
                    onInlineTextChange(widget.id, nextText)
                    return
                  }
                }
              }
            }
          }}
          aria-label={
            widget.type.toUpperCase() === 'BUTTON' ? t('designer.canvas.editButtonText') : t('designer.canvas.editText')
          }
          className="h-full w-full border-2 border-blue-400 bg-white/95 px-2 text-slate-950 outline-none"
          style={{
            fontFamily: typeof widget.config.fontFamily === 'string' ? widget.config.fontFamily : undefined,
            fontSize: typeof widget.config.fontSize === 'number' ? widget.config.fontSize : undefined,
            fontWeight:
              typeof widget.config.fontWeight === 'number'
                ? widget.config.fontWeight
                : widget.type.toUpperCase() === 'BUTTON' || widget.type.toUpperCase() === 'PUSH_BUTTON'
                  ? 600
                  : 400,
            fontStyle: widget.config.fontStyle === 'italic' ? 'italic' : undefined,
            textDecoration: (() => {
              const isUnderline =
                typeof widget.config.textDecoration === 'string'
                  ? widget.config.textDecoration.includes('underline')
                  : widget.config.underline === true
              const isLineThrough =
                typeof widget.config.textDecoration === 'string'
                  ? widget.config.textDecoration.includes('line-through')
                  : widget.config.strikethrough === true || widget.config.strike === true
              const parts = [isUnderline && 'underline', isLineThrough && 'line-through'].filter(Boolean)
              return parts.length > 0 ? parts.join(' ') : undefined
            })(),
            textAlign:
              widget.config.align === 'left' || widget.config.align === 'right' || widget.config.align === 'center'
                ? widget.config.align
                : 'center',
          }}
        />
      ) : (
        <WidgetRenderer
          widget={renderedWidget}
          values={values}
          projectId={projectId}
          runtime={runtime}
          locale={locale}
          projectLanguages={projectLanguages}
          onLocaleChange={onLocaleChange}
        />
      )}
      {selected &&
        showResizeHandles &&
        !handActive &&
        !widget.locked &&
        RESIZE_HANDLES.filter((handle) => resizeRules.handles.includes(handle.direction)).map((handle) => (
          <Button
            variant="ghost"
            key={handle.direction}
            type="button"
            data-resize-handle={handle.direction}
            aria-label={t(handle.labelKey)}
            onPointerDown={(event) => onResizeStart(event, widget, handle.direction)}
            className={`absolute z-10 min-h-0 touch-none rounded-sm border border-background bg-primary p-0 hover:bg-primary ${handle.className}`}
            style={{
              cursor: handle.cursor,
              width: 10 / zoom,
              height: 10 / zoom,
              borderWidth: 1 / zoom,
              borderRadius: 2 / zoom,
            }}
          />
        ))}
      {selected && showResizeHandles && !handActive && !widget.locked && !popupWidget && onRotateCommit && (
        <Button
          variant="ghost"
          type="button"
          aria-label={t('designer.tools.rotate')}
          title={t('designer.tools.rotateHint')}
          onPointerDown={beginRotate}
          onPointerMove={moveRotate}
          onPointerUp={(event) => endRotate(event)}
          onPointerCancel={(event) => endRotate(event, true)}
          className="absolute left-1/2 z-10 flex min-h-0 p-0 -translate-x-1/2 touch-none items-center justify-center rounded-full border border-primary bg-background text-primary shadow-sm"
          style={{ cursor: 'grab', top: -28 / zoom, width: 20 / zoom, height: 20 / zoom, borderWidth: 1 / zoom }}
        >
          <RotateCw style={{ width: 11 / zoom, height: 11 / zoom }} aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}

/** Same render unless a prop changed, or a reading of a tag this widget reads changed. */
function sameCanvasWidget(prev: CanvasWidgetProps, next: CanvasWidgetProps): boolean {
  for (const key of Object.keys(next) as Array<keyof CanvasWidgetProps>) {
    if (key !== 'values' && !Object.is(prev[key], next[key])) return false
  }
  return sameBoundTagValues(next.renderedWidget, prev.values, next.values)
}

/**
 * One widget on the design canvas: wrapper with selection outline, resize
 * handles and inline text editing around the shared `WidgetRenderer`.
 * Memoized, so a selection change, guide update or live value re-renders only
 * the widgets it concerns.
 */
export const CanvasWidget = memo(CanvasWidgetComponent, sameCanvasWidget)
