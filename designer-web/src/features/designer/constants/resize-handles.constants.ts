import type { ResizeHandle } from '../utils/widget-resize.utils'

/** Resize handles drawn around a selected widget, in the order they render. */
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
