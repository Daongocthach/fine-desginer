import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import type { WidgetConfig } from '@/features/widgets/types'
import {
  BLEND_MODES,
  CLIP_SHAPES,
  type BlendMode,
  type ClipShape,
  type ColorFilter,
} from '@/features/widgets/types/frame-style.types'
import { FigmaNumberField } from '../../FigmaField'
import { configString } from '../../../utils/inspector.utils'
import { InspectorSection } from '../../InspectorSection'
import { SelectControl } from '../InspectorControls'
import { INSPECTOR_LABEL_CLASS, INSPECTOR_PAIR_CLASS } from '../inspector-styles'
import type { EffectsSectionProps } from './figma-design.types'

type FilterKey = keyof ColorFilter

interface FilterField {
  key: FilterKey
  min: number
  max: number
  /** Value that does not change the widget; written as "remove this key". */
  neutral: number
  unit: '%' | 'deg'
}

const FILTER_FIELDS: readonly FilterField[] = [
  { key: 'grayscale', min: 0, max: 100, neutral: 0, unit: '%' },
  { key: 'brightness', min: 0, max: 200, neutral: 100, unit: '%' },
  { key: 'contrast', min: 0, max: 200, neutral: 100, unit: '%' },
  { key: 'saturate', min: 0, max: 200, neutral: 100, unit: '%' },
  { key: 'hueRotate', min: -180, max: 180, neutral: 0, unit: 'deg' },
  { key: 'invert', min: 0, max: 100, neutral: 0, unit: '%' },
  { key: 'sepia', min: 0, max: 100, neutral: 0, unit: '%' },
]

function readFilter(config: WidgetConfig): ColorFilter {
  const value = config.filter
  return value && typeof value === 'object' ? (value as ColorFilter) : {}
}

/** Colour filters of the whole widget, layer blend mode against the screen and clip shape. */
export function FilterSection({ widget, onConfigChange }: EffectsSectionProps) {
  const { t } = useTranslation()
  const config = widget.config
  const filter = readFilter(config)
  const hasFilter = Object.keys(filter).length > 0
  const rawBlend = configString(config, 'blendMode', 'normal')
  const blendMode: BlendMode = (BLEND_MODES as readonly string[]).includes(rawBlend)
    ? (rawBlend as BlendMode)
    : 'normal'
  const rawClip = configString(config, 'clipShape', 'none')
  const clipShape: ClipShape = (CLIP_SHAPES as readonly string[]).includes(rawClip) ? (rawClip as ClipShape) : 'none'

  const writeFilterValue = (field: FilterField, value: number) => {
    const next: ColorFilter = { ...filter, [field.key]: value }
    if (value === field.neutral) delete next[field.key]
    onConfigChange({ filter: Object.keys(next).length > 0 ? next : undefined })
  }

  return (
    <InspectorSection
      id="design.filters"
      title={t('designer.inspector.frameStyle.filters')}
      defaultOpen={hasFilter || blendMode !== 'normal' || clipShape !== 'none'}
    >
      <div className="space-y-2">
        <div className={INSPECTOR_PAIR_CLASS}>
          {FILTER_FIELDS.map((field) => {
            const label = t(`designer.inspector.frameStyle.${field.key}`)
            return (
              <div key={field.key}>
                <span className={INSPECTOR_LABEL_CLASS}>{label}</span>
                <FigmaNumberField
                  ariaLabel={label}
                  value={filter[field.key] ?? field.neutral}
                  min={field.min}
                  max={field.max}
                  unit={field.unit}
                  onChange={(value) => writeFilterValue(field, value)}
                />
              </div>
            )
          })}
        </div>
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!hasFilter}
            onClick={() => onConfigChange({ filter: undefined })}
          >
            {t('designer.inspector.frameStyle.resetFilters')}
          </Button>
        </div>
        <SelectControl<BlendMode>
          label={t('designer.inspector.frameStyle.layerBlend')}
          value={blendMode}
          options={BLEND_MODES.map((mode) => ({
            value: mode,
            label: t(`designer.inspector.frameStyle.blendModes.${mode}`),
          }))}
          onChange={(mode) => onConfigChange({ blendMode: mode === 'normal' ? undefined : mode })}
        />
        <SelectControl<ClipShape>
          label={t('designer.inspector.frameStyle.clipShape')}
          value={clipShape}
          options={CLIP_SHAPES.map((shape) => ({
            value: shape,
            label: t(`designer.inspector.frameStyle.clipShapes.${shape}`),
          }))}
          onChange={(shape) => onConfigChange({ clipShape: shape === 'none' ? undefined : shape })}
        />
      </div>
    </InspectorSection>
  )
}
