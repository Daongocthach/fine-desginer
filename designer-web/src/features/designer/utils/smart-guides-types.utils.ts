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

export const SNAP_THRESHOLD = 6

export type ResizeHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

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
