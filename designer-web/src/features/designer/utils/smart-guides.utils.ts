import { snapValue } from './precision.utils'

export interface Rect {
  id?: string
  x: number
  y: number
  width: number
  height: number
}

export interface AlignmentGuide {
  id: string
  type: 'vertical' | 'horizontal'
  coordinate: number
  start: number
  end: number
  isCenter?: boolean
  isCanvas?: boolean
  label?: string
}

export interface DistanceGuide {
  id: string
  direction: 'left' | 'right' | 'top' | 'bottom'
  axis: 'horizontal' | 'vertical'
  x1: number
  y1: number
  x2: number
  y2: number
  distance: number
  isEqual?: boolean
}

export interface SnapResult {
  x: number
  y: number
  alignmentGuides: AlignmentGuide[]
  distanceGuides: DistanceGuide[]
}

const SNAP_THRESHOLD = 6

/**
 * Calculates smart snapping and generates alignment & distance guides like Figma.
 */
export function calculateSmartSnap({
  dragged,
  targets,
  canvasWidth,
  canvasHeight,
  snapToGrid = false,
  gridSize = 10,
  snapThreshold = SNAP_THRESHOLD,
}: {
  dragged: Rect
  targets: Rect[]
  canvasWidth: number
  canvasHeight: number
  snapToGrid?: boolean
  gridSize?: number
  snapThreshold?: number
}): SnapResult {
  let snappedX: number
  let snappedY: number

  const alignmentGuides: AlignmentGuide[] = []
  const halfW = dragged.width / 2
  const halfH = dragged.height / 2

  // ---------------------------------------------------------------------------
  // 1. VERTICAL ALIGNMENT (X-axis snap)
  // ---------------------------------------------------------------------------
  interface XCandidate {
    diff: number
    snappedX: number
    guideCoord: number
    start: number
    end: number
    isCenter?: boolean
    isCanvas?: boolean
    label?: string
  }

  const xCandidates: XCandidate[] = []

  // Canvas Vertical Center (Screen center)
  const canvasCenterX = canvasWidth / 2
  const diffCanvasCenterX = canvasCenterX - (dragged.x + halfW)
  if (Math.abs(diffCanvasCenterX) <= snapThreshold) {
    xCandidates.push({
      diff: diffCanvasCenterX,
      snappedX: canvasCenterX - halfW,
      guideCoord: canvasCenterX,
      start: 0,
      end: canvasHeight,
      isCenter: true,
      isCanvas: true,
      label: 'Center',
    })
  }

  // Canvas Left & Right Edges
  const diffCanvasLeft = 0 - dragged.x
  if (Math.abs(diffCanvasLeft) <= snapThreshold) {
    xCandidates.push({
      diff: diffCanvasLeft,
      snappedX: 0,
      guideCoord: 0,
      start: 0,
      end: canvasHeight,
      isCanvas: true,
    })
  }

  const diffCanvasRight = canvasWidth - (dragged.x + dragged.width)
  if (Math.abs(diffCanvasRight) <= snapThreshold) {
    xCandidates.push({
      diff: diffCanvasRight,
      snappedX: canvasWidth - dragged.width,
      guideCoord: canvasWidth,
      start: 0,
      end: canvasHeight,
      isCanvas: true,
    })
  }

  // Target items horizontal alignments
  for (const target of targets) {
    const targetCenterX = target.x + target.width / 2

    // Center-to-center
    const diffCenter = targetCenterX - (dragged.x + halfW)
    if (Math.abs(diffCenter) <= snapThreshold) {
      xCandidates.push({
        diff: diffCenter,
        snappedX: targetCenterX - halfW,
        guideCoord: targetCenterX,
        start: Math.min(dragged.y, target.y) - 8,
        end: Math.max(dragged.y + dragged.height, target.y + target.height) + 8,
        isCenter: true,
      })
    }

    // Left-to-left
    const diffLeftLeft = target.x - dragged.x
    if (Math.abs(diffLeftLeft) <= snapThreshold) {
      xCandidates.push({
        diff: diffLeftLeft,
        snappedX: target.x,
        guideCoord: target.x,
        start: Math.min(dragged.y, target.y) - 8,
        end: Math.max(dragged.y + dragged.height, target.y + target.height) + 8,
      })
    }

    // Right-to-right
    const diffRightRight = target.x + target.width - (dragged.x + dragged.width)
    if (Math.abs(diffRightRight) <= snapThreshold) {
      const coord = target.x + target.width
      xCandidates.push({
        diff: diffRightRight,
        snappedX: coord - dragged.width,
        guideCoord: coord,
        start: Math.min(dragged.y, target.y) - 8,
        end: Math.max(dragged.y + dragged.height, target.y + target.height) + 8,
      })
    }

    // Left-to-right (Dragged Left aligns with Target Right)
    const diffLeftRight = target.x + target.width - dragged.x
    if (Math.abs(diffLeftRight) <= snapThreshold) {
      const coord = target.x + target.width
      xCandidates.push({
        diff: diffLeftRight,
        snappedX: coord,
        guideCoord: coord,
        start: Math.min(dragged.y, target.y) - 8,
        end: Math.max(dragged.y + dragged.height, target.y + target.height) + 8,
      })
    }

    // Right-to-left (Dragged Right aligns with Target Left)
    const diffRightLeft = target.x - (dragged.x + dragged.width)
    if (Math.abs(diffRightLeft) <= snapThreshold) {
      const coord = target.x
      xCandidates.push({
        diff: diffRightLeft,
        snappedX: coord - dragged.width,
        guideCoord: coord,
        start: Math.min(dragged.y, target.y) - 8,
        end: Math.max(dragged.y + dragged.height, target.y + target.height) + 8,
      })
    }
  }

  // Find best X candidate
  if (xCandidates.length > 0) {
    xCandidates.sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))
    const bestX = xCandidates[0]
    snappedX = bestX.snappedX

    // Collect all guides matching this snapped position
    for (const c of xCandidates) {
      if (Math.abs(c.snappedX - snappedX) < 0.5) {
        alignmentGuides.push({
          id: `v-${c.guideCoord}-${alignmentGuides.length}`,
          type: 'vertical',
          coordinate: c.guideCoord,
          start: c.start,
          end: c.end,
          isCenter: c.isCenter,
          isCanvas: c.isCanvas,
          label: c.label,
        })
      }
    }
  } else if (snapToGrid) {
    snappedX = snapValue(dragged.x, true, gridSize)
  } else {
    snappedX = Math.round(dragged.x * 10) / 10
  }

  // ---------------------------------------------------------------------------
  // 2. HORIZONTAL ALIGNMENT (Y-axis snap)
  // ---------------------------------------------------------------------------
  interface YCandidate {
    diff: number
    snappedY: number
    guideCoord: number
    start: number
    end: number
    isCenter?: boolean
    isCanvas?: boolean
    label?: string
  }

  const yCandidates: YCandidate[] = []

  // Canvas Horizontal Center (Screen center)
  const canvasCenterY = canvasHeight / 2
  const diffCanvasCenterY = canvasCenterY - (dragged.y + halfH)
  if (Math.abs(diffCanvasCenterY) <= snapThreshold) {
    yCandidates.push({
      diff: diffCanvasCenterY,
      snappedY: canvasCenterY - halfH,
      guideCoord: canvasCenterY,
      start: 0,
      end: canvasWidth,
      isCenter: true,
      isCanvas: true,
      label: 'Center',
    })
  }

  // Canvas Top & Bottom Edges
  const diffCanvasTop = 0 - dragged.y
  if (Math.abs(diffCanvasTop) <= snapThreshold) {
    yCandidates.push({
      diff: diffCanvasTop,
      snappedY: 0,
      guideCoord: 0,
      start: 0,
      end: canvasWidth,
      isCanvas: true,
    })
  }

  const diffCanvasBottom = canvasHeight - (dragged.y + dragged.height)
  if (Math.abs(diffCanvasBottom) <= snapThreshold) {
    yCandidates.push({
      diff: diffCanvasBottom,
      snappedY: canvasHeight - dragged.height,
      guideCoord: canvasHeight,
      start: 0,
      end: canvasWidth,
      isCanvas: true,
    })
  }

  // Target items vertical alignments
  for (const target of targets) {
    const targetCenterY = target.y + target.height / 2

    // Center-to-center
    const diffCenter = targetCenterY - (dragged.y + halfH)
    if (Math.abs(diffCenter) <= snapThreshold) {
      yCandidates.push({
        diff: diffCenter,
        snappedY: targetCenterY - halfH,
        guideCoord: targetCenterY,
        start: Math.min(snappedX, target.x) - 8,
        end: Math.max(snappedX + dragged.width, target.x + target.width) + 8,
        isCenter: true,
      })
    }

    // Top-to-top
    const diffTopTop = target.y - dragged.y
    if (Math.abs(diffTopTop) <= snapThreshold) {
      yCandidates.push({
        diff: diffTopTop,
        snappedY: target.y,
        guideCoord: target.y,
        start: Math.min(snappedX, target.x) - 8,
        end: Math.max(snappedX + dragged.width, target.x + target.width) + 8,
      })
    }

    // Bottom-to-bottom
    const diffBottomBottom = target.y + target.height - (dragged.y + dragged.height)
    if (Math.abs(diffBottomBottom) <= snapThreshold) {
      const coord = target.y + target.height
      yCandidates.push({
        diff: diffBottomBottom,
        snappedY: coord - dragged.height,
        guideCoord: coord,
        start: Math.min(snappedX, target.x) - 8,
        end: Math.max(snappedX + dragged.width, target.x + target.width) + 8,
      })
    }

    // Top-to-bottom (Dragged Top aligns with Target Bottom)
    const diffTopBottom = target.y + target.height - dragged.y
    if (Math.abs(diffTopBottom) <= snapThreshold) {
      const coord = target.y + target.height
      yCandidates.push({
        diff: diffTopBottom,
        snappedY: coord,
        guideCoord: coord,
        start: Math.min(snappedX, target.x) - 8,
        end: Math.max(snappedX + dragged.width, target.x + target.width) + 8,
      })
    }

    // Bottom-to-top (Dragged Bottom aligns with Target Top)
    const diffBottomTop = target.y - (dragged.y + dragged.height)
    if (Math.abs(diffBottomTop) <= snapThreshold) {
      const coord = target.y
      yCandidates.push({
        diff: diffBottomTop,
        snappedY: coord - dragged.height,
        guideCoord: coord,
        start: Math.min(snappedX, target.x) - 8,
        end: Math.max(snappedX + dragged.width, target.x + target.width) + 8,
      })
    }
  }

  // Find best Y candidate
  if (yCandidates.length > 0) {
    yCandidates.sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))
    const bestY = yCandidates[0]
    snappedY = bestY.snappedY

    for (const c of yCandidates) {
      if (Math.abs(c.snappedY - snappedY) < 0.5) {
        alignmentGuides.push({
          id: `h-${c.guideCoord}-${alignmentGuides.length}`,
          type: 'horizontal',
          coordinate: c.guideCoord,
          start: c.start,
          end: c.end,
          isCenter: c.isCenter,
          isCanvas: c.isCanvas,
          label: c.label,
        })
      }
    }
  } else if (snapToGrid) {
    snappedY = snapValue(dragged.y, true, gridSize)
  } else {
    snappedY = Math.round(dragged.y * 10) / 10
  }

  // Current placed rect with snapped coords
  const currentRect: Rect = {
    x: snappedX,
    y: snappedY,
    width: dragged.width,
    height: dragged.height,
  }

  // ---------------------------------------------------------------------------
  // 3. DISTANCE / SPACING GUIDES TO NEIGHBORS & EQUAL SPACING
  // ---------------------------------------------------------------------------
  const distanceGuides = calculateDistanceGuides({
    subject: currentRect,
    targets,
    canvasWidth,
    canvasHeight,
  })

  return {
    x: snappedX,
    y: snappedY,
    alignmentGuides,
    distanceGuides,
  }
}

/**
 * Calculates distances between a subject rect and its closest neighbors in 4 directions,
 * including equal spacing flags.
 */
export function calculateDistanceGuides({
  subject,
  targets,
  canvasWidth,
  canvasHeight,
}: {
  subject: Rect
  targets: Rect[]
  canvasWidth: number
  canvasHeight: number
}): DistanceGuide[] {
  const guides: DistanceGuide[] = []

  const sLeft = subject.x
  const sRight = subject.x + subject.width
  const sTop = subject.y
  const sBottom = subject.y + subject.height
  const sMidX = subject.x + subject.width / 2
  const sMidY = subject.y + subject.height / 2

  // 1. LEFT NEIGHBOR
  let closestLeft: { target?: Rect; gap: number } = { gap: Infinity }
  for (const t of targets) {
    const tRight = t.x + t.width
    if (tRight <= sLeft) {
      const gap = sLeft - tRight
      const vOverlap = Math.max(0, Math.min(sBottom, t.y + t.height) - Math.max(sTop, t.y))
      if (gap < closestLeft.gap || (gap === closestLeft.gap && vOverlap > 0)) {
        closestLeft = { target: t, gap }
      }
    }
  }

  if (closestLeft.target && closestLeft.gap > 0 && closestLeft.gap < 1000) {
    const t = closestLeft.target
    const vOverlapStart = Math.max(sTop, t.y)
    const vOverlapEnd = Math.min(sBottom, t.y + t.height)
    const lineY = vOverlapEnd > vOverlapStart ? (vOverlapStart + vOverlapEnd) / 2 : sMidY

    guides.push({
      id: `dist-left-${t.id || 'target'}`,
      direction: 'left',
      axis: 'horizontal',
      x1: t.x + t.width,
      y1: lineY,
      x2: sLeft,
      y2: lineY,
      distance: closestLeft.gap,
    })
  } else if (!closestLeft.target && sLeft > 0) {
    // Distance to canvas left edge
    guides.push({
      id: 'dist-canvas-left',
      direction: 'left',
      axis: 'horizontal',
      x1: 0,
      y1: sMidY,
      x2: sLeft,
      y2: sMidY,
      distance: sLeft,
    })
  }

  // 2. RIGHT NEIGHBOR
  let closestRight: { target?: Rect; gap: number } = { gap: Infinity }
  for (const t of targets) {
    if (t.x >= sRight) {
      const gap = t.x - sRight
      const vOverlap = Math.max(0, Math.min(sBottom, t.y + t.height) - Math.max(sTop, t.y))
      if (gap < closestRight.gap || (gap === closestRight.gap && vOverlap > 0)) {
        closestRight = { target: t, gap }
      }
    }
  }

  if (closestRight.target && closestRight.gap > 0 && closestRight.gap < 1000) {
    const t = closestRight.target
    const vOverlapStart = Math.max(sTop, t.y)
    const vOverlapEnd = Math.min(sBottom, t.y + t.height)
    const lineY = vOverlapEnd > vOverlapStart ? (vOverlapStart + vOverlapEnd) / 2 : sMidY

    guides.push({
      id: `dist-right-${t.id || 'target'}`,
      direction: 'right',
      axis: 'horizontal',
      x1: sRight,
      y1: lineY,
      x2: t.x,
      y2: lineY,
      distance: closestRight.gap,
    })
  } else if (!closestRight.target && canvasWidth - sRight > 0) {
    // Distance to canvas right edge
    guides.push({
      id: 'dist-canvas-right',
      direction: 'right',
      axis: 'horizontal',
      x1: sRight,
      y1: sMidY,
      x2: canvasWidth,
      y2: sMidY,
      distance: canvasWidth - sRight,
    })
  }

  // 3. TOP NEIGHBOR
  let closestTop: { target?: Rect; gap: number } = { gap: Infinity }
  for (const t of targets) {
    const tBottom = t.y + t.height
    if (tBottom <= sTop) {
      const gap = sTop - tBottom
      const hOverlap = Math.max(0, Math.min(sRight, t.x + t.width) - Math.max(sLeft, t.x))
      if (gap < closestTop.gap || (gap === closestTop.gap && hOverlap > 0)) {
        closestTop = { target: t, gap }
      }
    }
  }

  if (closestTop.target && closestTop.gap > 0 && closestTop.gap < 1000) {
    const t = closestTop.target
    const hOverlapStart = Math.max(sLeft, t.x)
    const hOverlapEnd = Math.min(sRight, t.x + t.width)
    const lineX = hOverlapEnd > hOverlapStart ? (hOverlapStart + hOverlapEnd) / 2 : sMidX

    guides.push({
      id: `dist-top-${t.id || 'target'}`,
      direction: 'top',
      axis: 'vertical',
      x1: lineX,
      y1: t.y + t.height,
      x2: lineX,
      y2: sTop,
      distance: closestTop.gap,
    })
  } else if (!closestTop.target && sTop > 0) {
    // Distance to canvas top edge
    guides.push({
      id: 'dist-canvas-top',
      direction: 'top',
      axis: 'vertical',
      x1: sMidX,
      y1: 0,
      x2: sMidX,
      y2: sTop,
      distance: sTop,
    })
  }

  // 4. BOTTOM NEIGHBOR
  let closestBottom: { target?: Rect; gap: number } = { gap: Infinity }
  for (const t of targets) {
    if (t.y >= sBottom) {
      const gap = t.y - sBottom
      const hOverlap = Math.max(0, Math.min(sRight, t.x + t.width) - Math.max(sLeft, t.x))
      if (gap < closestBottom.gap || (gap === closestBottom.gap && hOverlap > 0)) {
        closestBottom = { target: t, gap }
      }
    }
  }

  if (closestBottom.target && closestBottom.gap > 0 && closestBottom.gap < 1000) {
    const t = closestBottom.target
    const hOverlapStart = Math.max(sLeft, t.x)
    const hOverlapEnd = Math.min(sRight, t.x + t.width)
    const lineX = hOverlapEnd > hOverlapStart ? (hOverlapStart + hOverlapEnd) / 2 : sMidX

    guides.push({
      id: `dist-bottom-${t.id || 'target'}`,
      direction: 'bottom',
      axis: 'vertical',
      x1: lineX,
      y1: sBottom,
      x2: lineX,
      y2: t.y,
      distance: closestBottom.gap,
    })
  } else if (!closestBottom.target && canvasHeight - sBottom > 0) {
    // Distance to canvas bottom edge
    guides.push({
      id: 'dist-canvas-bottom',
      direction: 'bottom',
      axis: 'vertical',
      x1: sMidX,
      y1: sBottom,
      x2: sMidX,
      y2: canvasHeight,
      distance: canvasHeight - sBottom,
    })
  }

  // Check Equal Spacing on horizontal axis
  const leftGuide = guides.find((g) => g.direction === 'left')
  const rightGuide = guides.find((g) => g.direction === 'right')
  if (leftGuide && rightGuide && Math.abs(leftGuide.distance - rightGuide.distance) <= 1) {
    leftGuide.isEqual = true
    rightGuide.isEqual = true
  }

  // Check Equal Spacing on vertical axis
  const topGuide = guides.find((g) => g.direction === 'top')
  const bottomGuide = guides.find((g) => g.direction === 'bottom')
  if (topGuide && bottomGuide && Math.abs(topGuide.distance - bottomGuide.distance) <= 1) {
    topGuide.isEqual = true
    bottomGuide.isEqual = true
  }

  return guides
}

export type ResizeHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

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

export interface RotationGuide {
  id: string
  angle: number
  /** 'cardinal' for 0, 90, 180, 270; 'diagonal' for 45, 135, 225, 315; 'step' for other 15-deg steps */
  kind: 'cardinal' | 'diagonal' | 'step'
  label?: string
}

export interface RotationSnapResult {
  rotation: number
  snapped: boolean
  guide: RotationGuide | null
}

export const CARDINAL_ANGLES = [0, 90, 180, 270, 360] as const
export const DIAGONAL_ANGLES = [45, 135, 225, 315] as const

/**
 * Snaps a rotation angle in degrees (clockwise) to standard cardinal (0°, 90°, 180°, 270°)
 * and diagonal (45°, 135°, 225°, 315°) angles with magnetic snapping threshold,
 * or 15° step snapping when Shift is pressed.
 */
export function calculateRotationSnap({
  rawAngle,
  shiftKey = false,
  snapThreshold = 5,
}: {
  rawAngle: number
  shiftKey?: boolean
  snapThreshold?: number
}): RotationSnapResult {
  // Normalize raw angle to [0, 360)
  const normalized = ((rawAngle % 360) + 360) % 360

  if (shiftKey) {
    // 15° increments when Shift is held
    const snapped = Math.round(normalized / 15) * 15
    const finalRot = ((snapped % 360) + 360) % 360
    const isCardinal = finalRot % 90 === 0
    const isDiagonal = finalRot % 45 === 0 && !isCardinal
    return {
      rotation: finalRot,
      snapped: true,
      guide: {
        id: `rot-shift-${finalRot}`,
        angle: finalRot,
        kind: isCardinal ? 'cardinal' : isDiagonal ? 'diagonal' : 'step',
        label: `${finalRot}°`,
      },
    }
  }

  // 1. Check Cardinal angles first (highest magnetic priority, 0, 90, 180, 270)
  for (const target of [0, 90, 180, 270, 360]) {
    const diff = Math.abs(normalized - target)
    if (diff <= snapThreshold || Math.abs(diff - 360) <= snapThreshold) {
      const angle = target === 360 ? 0 : target
      return {
        rotation: angle,
        snapped: true,
        guide: {
          id: `rot-cardinal-${angle}`,
          angle,
          kind: 'cardinal',
          label: `${angle}°`,
        },
      }
    }
  }

  // 2. Check Diagonal angles (45, 135, 225, 315)
  for (const target of DIAGONAL_ANGLES) {
    if (Math.abs(normalized - target) <= snapThreshold) {
      return {
        rotation: target,
        snapped: true,
        guide: {
          id: `rot-diagonal-${target}`,
          angle: target,
          kind: 'diagonal',
          label: `${target}°`,
        },
      }
    }
  }

  return {
    rotation: Math.round(normalized),
    snapped: false,
    guide: null,
  }
}
