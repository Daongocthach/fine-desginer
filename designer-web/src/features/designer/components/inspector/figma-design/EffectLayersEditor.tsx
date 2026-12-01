import { ChevronDown, ChevronUp, Eye, EyeOff, Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  EFFECT_TYPES,
  type EffectLayer,
  type EffectType,
  type ShadowEffect,
} from '@/features/widgets/types/frame-style.types'
import { FigmaIconButton, FigmaNumberField } from '../../FigmaField'
import { configList, listOrUnset, moveBy, removeAt, replaceAt, updateAt } from './layer-list.utils'
import { ColorControl, CompactSelect } from '../InspectorControls'
import { INSPECTOR_BLOCK_TITLE_CLASS, INSPECTOR_LABEL_CLASS, INSPECTOR_PAIR_CLASS } from '../inspector-styles'
import type { EffectsSectionProps } from './figma-design.types'

const DEFAULT_SHADOW = { x: 0, y: 4, blur: 8, spread: 0, color: 'rgba(0,0,0,0.25)' }
const DEFAULT_BLUR_RADIUS = 4

function isShadow(effect: EffectLayer): effect is ShadowEffect {
  return effect.type === 'drop-shadow' || effect.type === 'inner-shadow'
}

function isShadowType(type: EffectType): type is ShadowEffect['type'] {
  return type === 'drop-shadow' || type === 'inner-shadow'
}

/** Keeps the show/hide flag when an effect is rebuilt. */
function hiddenPart(effect: EffectLayer): { hidden?: true } {
  return effect.hidden ? { hidden: true } : {}
}

/** Switching within a family keeps the values; switching family starts from the defaults. */
function convertEffect(effect: EffectLayer, type: EffectType): EffectLayer {
  if (effect.type === type) return effect
  if (isShadowType(type)) {
    if (isShadow(effect)) return { ...effect, type }
    return { type, ...DEFAULT_SHADOW, ...hiddenPart(effect) }
  }
  if (isShadow(effect)) return { type, radius: DEFAULT_BLUR_RADIUS, ...hiddenPart(effect) }
  return { ...effect, type }
}

/** Ordered list of `config.effects`: shadows and blurs, top first. */
export function EffectLayersEditor({ widget, onConfigChange }: EffectsSectionProps) {
  const { t } = useTranslation()
  const effects = configList<EffectLayer>(widget.config, 'effects')
  const commit = (next: EffectLayer[]) => onConfigChange({ effects: listOrUnset(next) })
  const typeOptions = EFFECT_TYPES.map((type) => ({
    value: type,
    label: t(`designer.inspector.frameStyle.effectTypes.${type}`),
  }))
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className={INSPECTOR_BLOCK_TITLE_CLASS}>{t('designer.inspector.frameStyle.effects')}</span>
        <FigmaIconButton
          title={t('designer.inspector.frameStyle.addEffect')}
          onClick={() => commit([...effects, { type: 'drop-shadow', ...DEFAULT_SHADOW }])}
        >
          <Plus size={12} />
        </FigmaIconButton>
      </div>
      {effects.map((effect, index) => {
        const update = (patch: Partial<EffectLayer>) => commit(updateAt(effects, index, patch))
        return (
          <div key={index} className="space-y-2 rounded-lg border border-input/60 p-2">
            <div className="flex items-center gap-0.5">
              <CompactSelect<EffectType>
                label={t('designer.inspector.frameStyle.type')}
                value={effect.type}
                options={typeOptions}
                onChange={(type) => commit(replaceAt(effects, index, convertEffect(effect, type)))}
                className="h-7 min-w-0 flex-1"
              />
              <FigmaIconButton
                title={t('designer.inspector.frameStyle.toggleVisible')}
                aria-pressed={!effect.hidden}
                onClick={() =>
                  commit(replaceAt(effects, index, { ...effect, hidden: effect.hidden ? undefined : true }))
                }
              >
                {effect.hidden ? <EyeOff size={12} /> : <Eye size={12} />}
              </FigmaIconButton>
              <FigmaIconButton
                title={t('designer.inspector.frameStyle.moveUp')}
                disabled={index === 0}
                onClick={() => commit(moveBy(effects, index, -1))}
              >
                <ChevronUp size={12} />
              </FigmaIconButton>
              <FigmaIconButton
                title={t('designer.inspector.frameStyle.moveDown')}
                disabled={index === effects.length - 1}
                onClick={() => commit(moveBy(effects, index, 1))}
              >
                <ChevronDown size={12} />
              </FigmaIconButton>
              <FigmaIconButton
                title={t('designer.inspector.frameStyle.remove')}
                onClick={() => commit(removeAt(effects, index))}
              >
                <Trash2 size={12} />
              </FigmaIconButton>
            </div>
            {isShadow(effect) ? (
              <>
                <div className={INSPECTOR_PAIR_CLASS}>
                  <EffectNumber
                    label={t('designer.inspector.frameStyle.x')}
                    prefix="X"
                    value={effect.x}
                    onChange={(x) => update({ x })}
                  />
                  <EffectNumber
                    label={t('designer.inspector.frameStyle.y')}
                    prefix="Y"
                    value={effect.y}
                    onChange={(y) => update({ y })}
                  />
                  <EffectNumber
                    label={t('designer.inspector.frameStyle.blur')}
                    prefix="B"
                    value={effect.blur}
                    min={0}
                    onChange={(blur) => update({ blur })}
                  />
                  <EffectNumber
                    label={t('designer.inspector.frameStyle.spread')}
                    prefix="S"
                    value={effect.spread}
                    onChange={(spread) => update({ spread })}
                  />
                </div>
                <ColorControl
                  alpha
                  allowGradient={false}
                  label={t('designer.inspector.frameStyle.color')}
                  value={effect.color}
                  fallback={DEFAULT_SHADOW.color}
                  onChange={(color) => update({ color })}
                />
              </>
            ) : (
              <div className={INSPECTOR_PAIR_CLASS}>
                <EffectNumber
                  label={t('designer.inspector.frameStyle.radius')}
                  prefix="R"
                  value={effect.radius}
                  min={0}
                  onChange={(radius) => update({ radius })}
                />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function EffectNumber({
  label,
  prefix,
  value,
  min,
  onChange,
}: {
  label: string
  prefix: string
  value: number
  min?: number
  onChange: (next: number) => void
}) {
  return (
    <div>
      <span className={INSPECTOR_LABEL_CLASS}>{label}</span>
      <FigmaNumberField prefix={prefix} ariaLabel={label} value={value} min={min} unit="px" onChange={onChange} />
    </div>
  )
}
