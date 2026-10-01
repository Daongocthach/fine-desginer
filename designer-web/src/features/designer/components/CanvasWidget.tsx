import { memo, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProjectLanguage } from '@/features/projects/types'
import type { TagValueSnapshot } from '@/features/tags/types'
import { WidgetRenderer } from '@/features/widgets/components/WidgetRenderer'
import type { DesignerWidget } from '@/features/widgets/types'
import { sameBoundTagValues } from '@/features/widgets/utils/binding-values.utils'

export type ResizeHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

const RESIZE_HANDLES: Array<{
  direction: ResizeHandle
  labelKey: string
  className: string
  cursor: string
}> = [
  {
    direction: 'nw',
    labelKey: 'designer.canvas.resizeHandle.topLeft',
    className: '-left-1.5 -top-1.5',
    cursor: 'nwse-resize',
  },
  {
    direction: 'n',
    labelKey: 'designer.canvas.resizeHandle.top',
    className: 'left-1/2 -top-1.5 -translate-x-1/2',
    cursor: 'ns-resize',
  },
  {
    direction: 'ne',
    labelKey: 'designer.canvas.resizeHandle.topRight',
    className: '-right-1.5 -top-1.5',
    cursor: 'nesw-resize',
  },
  {
    direction: 'e',
    labelKey: 'designer.canvas.resizeHandle.right',
    className: '-right-1.5 top-1/2 -translate-y-1/2',
    cursor: 'ew-resize',
  },
  {
    direction: 'se',
    labelKey: 'designer.canvas.resizeHandle.bottomRight',
    className: '-bottom-1.5 -right-1.5',
    cursor: 'nwse-resize',
  },
  {
    direction: 's',
    labelKey: 'designer.canvas.resizeHandle.bottom',
    className: '-bottom-1.5 left-1/2 -translate-x-1/2',
    cursor: 'ns-resize',
  },
  {
    direction: 'sw',
    labelKey: 'designer.canvas.resizeHandle.bottomLeft',
    className: '-bottom-1.5 -left-1.5',
    cursor: 'nesw-resize',
  },
  {
    direction: 'w',
    labelKey: 'designer.canvas.resizeHandle.left',
    className: '-left-1.5 top-1/2 -translate-y-1/2',
    cursor: 'ew-resize',
  },
]

export interface CanvasWidgetProps {
  widget: DesignerWidget
  /** What the renderer shows; popups are always shown on the canvas. */
  renderedWidget: DesignerWidget
  zIndex: number
  selected: boolean
  editing: boolean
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
  onInlineEditEnd: () => void
}

function CanvasWidgetComponent({
  widget,
  renderedWidget,
  zIndex,
  selected,
  editing,
  handActive,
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
  onInlineEditEnd,
}: CanvasWidgetProps) {
  const { t } = useTranslation()
  const popupWidget = widget.type.toUpperCase() === 'POPUP'
  return (
    <div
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
        cursor: handActive ? 'inherit' : widget.locked ? 'not-allowed' : 'move',
      }}
      className={
        selected ? 'outline outline-2 outline-blue-500' : 'hover:outline hover:outline-1 hover:outline-blue-400/70'
      }
    >
      {editing ? (
        <input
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
            }
          }}
          aria-label={
            widget.type.toUpperCase() === 'BUTTON' ? t('designer.canvas.editButtonText') : t('designer.canvas.editText')
          }
          className="h-full w-full border-2 border-blue-400 bg-white/95 px-2 text-center text-slate-950 outline-none"
          style={{ fontSize: typeof widget.config.fontSize === 'number' ? widget.config.fontSize : undefined }}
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
        !handActive &&
        !widget.locked &&
        RESIZE_HANDLES.map((handle) => (
          <button
            key={handle.direction}
            type="button"
            aria-label={t(handle.labelKey)}
            onPointerDown={(event) => onResizeStart(event, widget, handle.direction)}
            className={`absolute z-10 h-3 w-3 touch-none rounded-sm border border-white bg-blue-500 ${handle.className}`}
            style={{ cursor: handle.cursor }}
          />
        ))}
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
