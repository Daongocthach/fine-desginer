import type { DistanceGuide, Rect } from './smart-guides-types.utils'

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
