import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { TEXT_TRANSFORMS, type TextShadow, type TextTransform } from '@/features/widgets/types/frame-style.types'
import { FigmaNumberField } from '../../FigmaField'
import { configString } from '../../../utils/inspector.utils'
import { ColorControl, SelectControl, ToggleControl } from '../InspectorControls'
import { INSPECTOR_LABEL_CLASS, INSPECTOR_PAIR_CLASS } from '../inspector-styles'
import type { EffectsSectionProps } from './figma-design.types'

/** Shadow of a new text glow: a cyan halo around the glyphs. */
const DEFAULT_TEXT_SHADOW: TextShadow = { x: 0, y: 0, blur: 6, color: '#22d3ee' }

function isTextShadow(value: unknown): value is TextShadow {
  return typeof value === 'object' && value !== null
}

function isTextTransform(value: string): value is TextTransform {
  return (TEXT_TRANSFORMS as readonly string[]).includes(value)
}

/** Text shadow / glow toggle and fields, plus the letter case select, without the section around them. */
export function TextEffectsFields({ widget, onConfigChange }: EffectsSectionProps) {
  const { t } = useTranslation()
  const shadow = isTextShadow(widget.config.textShadow) ? widget.config.textShadow : undefined
  const rawTransform = configString(widget.config, 'textTransform', 'none')
  const transform: TextTransform = isTextTransform(rawTransform) ? rawTransform : 'none'
  const updateShadow = (patch: Partial<TextShadow>) => {
    if (shadow) onConfigChange({ textShadow: { ...shadow, ...patch } })
  }
  return (
    <>
      <ToggleControl
        label={t('designer.inspector.frameStyle.textShadow')}
        value={shadow !== undefined}
        onChange={(on) => onConfigChange({ textShadow: on ? { ...DEFAULT_TEXT_SHADOW } : undefined })}
      />
      {shadow && (
        <>
          <div className={INSPECTOR_PAIR_CLASS}>
            <div>
              <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.frameStyle.x')}</span>
              <FigmaNumberField
                prefix="X"
                ariaLabel={t('designer.inspector.frameStyle.x')}
                value={shadow.x}
                unit="px"
                onChange={(x) => updateShadow({ x })}
              />
            </div>
            <div>
              <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.frameStyle.y')}</span>
              <FigmaNumberField
                prefix="Y"
                ariaLabel={t('designer.inspector.frameStyle.y')}
                value={shadow.y}
                unit="px"
                onChange={(y) => updateShadow({ y })}
              />
            </div>
          </div>
          <div className={INSPECTOR_PAIR_CLASS}>
            <div>
              <span className={INSPECTOR_LABEL_CLASS}>{t('designer.inspector.frameStyle.blur')}</span>
              <FigmaNumberField
                prefix="B"
                ariaLabel={t('designer.inspector.frameStyle.blur')}
                value={shadow.blur}
                min={0}
                unit="px"
                onChange={(blur) => updateShadow({ blur })}
              />
            </div>
          </div>
          <ColorControl
            alpha
            allowGradient={false}
            label={t('designer.inspector.frameStyle.color')}
            value={shadow.color}
            fallback={DEFAULT_TEXT_SHADOW.color}
            onChange={(color) => updateShadow({ color })}
          />
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="w-full"
            onClick={() => updateShadow({ x: 0, y: 0 })}
          >
            {t('designer.inspector.frameStyle.textGlow')}
          </Button>
        </>
      )}
      <SelectControl
        label={t('designer.inspector.frameStyle.textTransform')}
        value={transform}
        options={TEXT_TRANSFORMS.map((value) => ({
          value,
          label: t(`designer.inspector.frameStyle.textTransforms.${value}`),
        }))}
        onChange={(next) => onConfigChange({ textTransform: next === 'none' ? undefined : next })}
      />
    </>
  )
}
