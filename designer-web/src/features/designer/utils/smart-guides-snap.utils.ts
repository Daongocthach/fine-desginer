import { snapValue } from './precision.utils'
import { SNAP_THRESHOLD, type AlignmentGuide, type Rect, type SnapResult } from './smart-guides-types.utils'
import { calculateDistanceGuides } from './smart-guides-distance.utils'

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
