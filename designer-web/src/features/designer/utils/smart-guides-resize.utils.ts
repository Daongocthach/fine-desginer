import { snapValue } from './precision.utils'
import { SNAP_THRESHOLD, type AlignmentGuide, type Rect, type ResizeHandle } from './smart-guides-types.utils'

export function calculateSmartResize({
  handle,
  startX,
  startY,
  startWidth,
  startHeight,
  dx,
  dy,
  targets,
  canvasWidth,
  canvasHeight,
  snapToGrid = false,
  gridSize = 10,
  snapThreshold = SNAP_THRESHOLD,
  minSize = 20,
}: {
  handle: ResizeHandle
  startX: number
  startY: number
  startWidth: number
  startHeight: number
  dx: number
  dy: number
  targets: Rect[]
  canvasWidth: number
  canvasHeight: number
  snapToGrid?: boolean
  gridSize?: number
  snapThreshold?: number
  minSize?: number
}): {
  x: number
  y: number
  width: number
  height: number
  alignmentGuides: AlignmentGuide[]
} {
  let x = startX
  let y = startY
  let width = startWidth
  let height = startHeight
  const alignmentGuides: AlignmentGuide[] = []

  const right = startX + startWidth
  const bottom = startY + startHeight

  // Horizontal resize
  if (handle.includes('w')) {
    const rawLeft = startX + dx
    let snappedLeft = rawLeft
    let bestDiff = Infinity
    let guideCoord: number | null = null

    for (const t of targets) {
      for (const edge of [t.x, t.x + t.width / 2, t.x + t.width]) {
        const diff = edge - rawLeft
        if (Math.abs(diff) <= snapThreshold && Math.abs(diff) < Math.abs(bestDiff)) {
          bestDiff = diff
          snappedLeft = edge
          guideCoord = edge
        }
      }
    }
    for (const edge of [0, canvasWidth / 2]) {
      const diff = edge - rawLeft
      if (Math.abs(diff) <= snapThreshold && Math.abs(diff) < Math.abs(bestDiff)) {
        bestDiff = diff
        snappedLeft = edge
        guideCoord = edge
      }
    }

    if (guideCoord !== null) {
      alignmentGuides.push({
        id: `v-resize-${guideCoord}`,
        type: 'vertical',
        coordinate: guideCoord,
        start: 0,
        end: canvasHeight,
      })
    } else if (snapToGrid) {
      snappedLeft = snapValue(rawLeft, true, gridSize)
    } else {
      snappedLeft = Math.round(rawLeft * 10) / 10
    }

    x = Math.min(snappedLeft, right - minSize)
    width = Math.round((right - x) * 10) / 10
  } else if (handle.includes('e')) {
    const rawRight = startWidth + dx + startX
    let snappedRight = rawRight
    let bestDiff = Infinity
    let guideCoord: number | null = null

    for (const t of targets) {
      for (const edge of [t.x, t.x + t.width / 2, t.x + t.width]) {
        const diff = edge - rawRight
        if (Math.abs(diff) <= snapThreshold && Math.abs(diff) < Math.abs(bestDiff)) {
          bestDiff = diff
          snappedRight = edge
          guideCoord = edge
        }
      }
    }
    for (const edge of [canvasWidth, canvasWidth / 2]) {
      const diff = edge - rawRight
      if (Math.abs(diff) <= snapThreshold && Math.abs(diff) < Math.abs(bestDiff)) {
        bestDiff = diff
        snappedRight = edge
        guideCoord = edge
      }
    }

    if (guideCoord !== null) {
      alignmentGuides.push({
        id: `v-resize-${guideCoord}`,
        type: 'vertical',
        coordinate: guideCoord,
        start: 0,
        end: canvasHeight,
      })
    } else if (snapToGrid) {
      snappedRight = snapValue(rawRight, true, gridSize)
    } else {
      snappedRight = Math.round(rawRight * 10) / 10
    }

    width = Math.round(Math.max(minSize, snappedRight - startX) * 10) / 10
  }

  // Vertical resize
  if (handle.includes('n')) {
    const rawTop = startY + dy
    let snappedTop = rawTop
    let bestDiff = Infinity
    let guideCoord: number | null = null

    for (const t of targets) {
      for (const edge of [t.y, t.y + t.height / 2, t.y + t.height]) {
        const diff = edge - rawTop
        if (Math.abs(diff) <= snapThreshold && Math.abs(diff) < Math.abs(bestDiff)) {
          bestDiff = diff
          snappedTop = edge
          guideCoord = edge
        }
      }
    }
    for (const edge of [0, canvasHeight / 2]) {
      const diff = edge - rawTop
      if (Math.abs(diff) <= snapThreshold && Math.abs(diff) < Math.abs(bestDiff)) {
        bestDiff = diff
        snappedTop = edge
        guideCoord = edge
      }
    }

    if (guideCoord !== null) {
      alignmentGuides.push({
        id: `h-resize-${guideCoord}`,
        type: 'horizontal',
        coordinate: guideCoord,
        start: 0,
        end: canvasWidth,
      })
    } else if (snapToGrid) {
      snappedTop = snapValue(rawTop, true, gridSize)
    } else {
      snappedTop = Math.round(rawTop * 10) / 10
    }

    y = Math.min(snappedTop, bottom - minSize)
    height = Math.round((bottom - y) * 10) / 10
  } else if (handle.includes('s')) {
    const rawBottom = startHeight + dy + startY
    let snappedBottom = rawBottom
    let bestDiff = Infinity
    let guideCoord: number | null = null

    for (const t of targets) {
      for (const edge of [t.y, t.y + t.height / 2, t.y + t.height]) {
        const diff = edge - rawBottom
        if (Math.abs(diff) <= snapThreshold && Math.abs(diff) < Math.abs(bestDiff)) {
          bestDiff = diff
          snappedBottom = edge
          guideCoord = edge
        }
      }
    }
    for (const edge of [canvasHeight, canvasHeight / 2]) {
      const diff = edge - rawBottom
      if (Math.abs(diff) <= snapThreshold && Math.abs(diff) < Math.abs(bestDiff)) {
        bestDiff = diff
        snappedBottom = edge
        guideCoord = edge
      }
    }

    if (guideCoord !== null) {
      alignmentGuides.push({
        id: `h-resize-${guideCoord}`,
        type: 'horizontal',
        coordinate: guideCoord,
        start: 0,
        end: canvasWidth,
      })
    } else if (snapToGrid) {
      snappedBottom = snapValue(rawBottom, true, gridSize)
    } else {
      snappedBottom = Math.round(rawBottom * 10) / 10
    }

    height = Math.round(Math.max(minSize, snappedBottom - startY) * 10) / 10
  }

  return { x, y, width, height, alignmentGuides }
}
