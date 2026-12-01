import { useTranslation } from 'react-i18next'
import { IMAGE_FITS, PATTERN_KINDS, type FillLayer } from '@/features/widgets/types/frame-style.types'
import { ColorControl, NumberControl, SelectControl, TextControl } from '../InspectorControls'
import { GradientStopsEditor } from './GradientStopsEditor'

const RADIAL_SHAPES = ['circle', 'ellipse'] as const

/** Type-specific fields of one fill layer (colour, gradient, image or pattern). */
export function FillLayerFields({ layer, onChange }: { layer: FillLayer; onChange: (layer: FillLayer) => void }) {
  const { t } = useTranslation()
  const f = (key: string) => t(`designer.inspector.frameStyle.${key}`)
  switch (layer.type) {
    case 'solid':
      return (
        <ColorControl
          label={f('color')}
          value={layer.color}
          allowGradient={false}
          onChange={(color) => onChange({ ...layer, color })}
        />
      )
    case 'linear':
      return (
        <>
          <NumberControl
            label={f('angle')}
            value={layer.angle}
            unit="°"
            step={1}
            onChange={(angle) => onChange({ ...layer, angle })}
          />
          <GradientStopsEditor stops={layer.stops} onChange={(stops) => onChange({ ...layer, stops })} />
        </>
      )
    case 'radial':
      return (
        <>
          <SelectControl
            label={f('shape')}
            value={layer.shape ?? 'circle'}
            options={RADIAL_SHAPES.map((shape) => ({
              value: shape,
              label: t(`designer.inspector.frameStyle.radialShapes.${shape}`),
            }))}
            onChange={(shape) => onChange({ ...layer, shape })}
          />
          <NumberControl
            label={f('centerX')}
            value={layer.centerX ?? 50}
            unit="%"
            min={0}
            max={100}
            step={1}
            onChange={(centerX) => onChange({ ...layer, centerX })}
          />
          <NumberControl
            label={f('centerY')}
            value={layer.centerY ?? 50}
            unit="%"
            min={0}
            max={100}
            step={1}
            onChange={(centerY) => onChange({ ...layer, centerY })}
          />
          <GradientStopsEditor stops={layer.stops} onChange={(stops) => onChange({ ...layer, stops })} />
        </>
      )
    case 'image':
      return (
        <>
          <TextControl
            label={f('imageUrl')}
            value={layer.src}
            placeholder="https://"
            onChange={(src) => onChange({ ...layer, src })}
          />
          <SelectControl
            label={f('fit')}
            value={layer.fit ?? 'cover'}
            options={IMAGE_FITS.map((fit) => ({
              value: fit,
              label: t(`designer.inspector.frameStyle.imageFits.${fit}`),
            }))}
            onChange={(fit) => onChange({ ...layer, fit })}
          />
        </>
      )
    case 'pattern':
      return (
        <>
          <SelectControl
            label={f('pattern')}
            value={layer.pattern}
            options={PATTERN_KINDS.map((pattern) => ({
              value: pattern,
              label: t(`designer.inspector.frameStyle.patterns.${pattern}`),
            }))}
            onChange={(pattern) => onChange({ ...layer, pattern })}
          />
          <ColorControl
            label={f('color')}
            value={layer.color}
            allowGradient={false}
            onChange={(color) => onChange({ ...layer, color })}
          />
          <NumberControl
            label={f('spacing')}
            value={layer.spacing ?? 8}
            unit="px"
            min={1}
            step={1}
            onChange={(spacing) => onChange({ ...layer, spacing })}
          />
          <NumberControl
            label={f('thickness')}
            value={layer.thickness ?? 1.5}
            unit="px"
            min={0.5}
            step={0.5}
            onChange={(thickness) => onChange({ ...layer, thickness })}
          />
        </>
      )
  }
}
