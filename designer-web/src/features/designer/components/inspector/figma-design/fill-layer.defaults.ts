import type { FillLayer, FillType, GradientStop } from '@/features/widgets/types/frame-style.types'

/** Two-stop ramp used by new gradient layers (fresh array each call). */
export function defaultGradientStops(): GradientStop[] {
  return [
    { color: '#ffffff', position: 0 },
    { color: '#94a3b8', position: 100 },
  ]
}

/** A new layer of `type` with sensible defaults for that type. */
export function createFillLayer(type: FillType): FillLayer {
  switch (type) {
    case 'solid':
      return { type, color: '#94a3b8' }
    case 'linear':
      return { type, angle: 180, stops: defaultGradientStops() }
    case 'radial':
      return { type, shape: 'circle', centerX: 50, centerY: 50, stops: defaultGradientStops() }
    case 'image':
      return { type, src: '', fit: 'cover' }
    case 'pattern':
      return { type, pattern: 'hatch', color: '#94a3b8', spacing: 8, thickness: 1.5 }
  }
}

/** Switches a layer to another type, keeping its visibility, opacity and blend mode. */
export function changeFillType(layer: FillLayer, type: FillType): FillLayer {
  const next = createFillLayer(type)
  return { ...next, hidden: layer.hidden, opacity: layer.opacity, blendMode: layer.blendMode }
}
