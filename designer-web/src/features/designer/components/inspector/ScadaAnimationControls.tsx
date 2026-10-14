import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import {
  SCADA_ANIMATION_EFFECTS,
  SCADA_ANIMATION_MODES,
  SCADA_ANIM_KEYS,
  SCADA_ANIM_LIMITS,
  SCADA_AREA_EFFECTS,
  type ScadaAnimationEffect,
  type ScadaAnimationMode,
} from '@/features/widgets/constants/scada-animation.constants'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import {
  readScadaAnimation,
  scadaAnimationModeOf,
  scadaAnimationPreset,
} from '@/features/widgets/utils/scada-animation.utils'
import { AnimationConditionEditor } from './AnimationConditionEditor'
import { ColorControl, InspectorHint, NumberControl, SegmentedControl, SelectControl } from './InspectorControls'

interface ScadaAnimationControlsProps {
  widget: DesignerWidget
  projectId?: string
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
}

const AREA_KEYS = [SCADA_ANIM_KEYS.x, SCADA_ANIM_KEYS.y, SCADA_ANIM_KEYS.width, SCADA_ANIM_KEYS.height] as const

/**
 * Animation of a SCADA symbol (pumps spin, tanks bubble…): run mode (always / on condition /
 * off), the effect, its color and speed, and the area of the drawing it uses.
 */
export function ScadaAnimationControls({ widget, projectId, onChange, onConfigChange }: ScadaAnimationControlsProps) {
  const { t } = useTranslation()
  const config = widget.config
  const mode = scadaAnimationModeOf(config)
  const settings = readScadaAnimation(config)
  const preset = scadaAnimationPreset(config.symbol)
  const area = SCADA_AREA_EFFECTS.includes(settings.effect)
  const custom = AREA_KEYS.some((key) => config[key] !== undefined)
  const key = (name: string) => `designer.properties.scadaAnim.${name}`
  return (
    <>
      <div className="pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {t(key('title'))}
      </div>
      <SegmentedControl<ScadaAnimationMode>
        label={t(key('mode'))}
        value={mode}
        options={SCADA_ANIMATION_MODES.map((value) => ({ value, label: t(key(`modes.${value}`)) }))}
        onChange={(animMode) => onConfigChange({ [SCADA_ANIM_KEYS.mode]: animMode })}
      />
      <InspectorHint>{t(key(`modeHints.${mode}`))}</InspectorHint>
      {mode === 'condition' && (
        <>
          <AnimationConditionEditor
            key={widget.id}
            widget={widget}
            property={SCADA_ANIM_KEYS.active}
            projectId={projectId}
            onBindingsChange={(bindings) => onChange({ bindings })}
          />
          {config.iconStatusEnabled === true && <InspectorHint>{t(key('statusFallback'))}</InspectorHint>}
        </>
      )}
      {mode !== 'off' && (
        <>
          <SelectControl<ScadaAnimationEffect>
            label={t(key('effect'))}
            value={settings.effect}
            options={SCADA_ANIMATION_EFFECTS.map((value) => ({ value, label: t(key(`effects.${value}`)) }))}
            onChange={(animEffect) => onConfigChange({ [SCADA_ANIM_KEYS.effect]: animEffect })}
          />
          <ColorControl
            label={t(key('color'))}
            value={
              typeof config[SCADA_ANIM_KEYS.color] === 'string' ? (config[SCADA_ANIM_KEYS.color] as string) : undefined
            }
            fallback={preset.color}
            onChange={(color) => onConfigChange({ [SCADA_ANIM_KEYS.color]: color })}
            onClear={() => onConfigChange({ [SCADA_ANIM_KEYS.color]: undefined })}
          />
          <NumberControl
            label={t(key('speed'))}
            value={settings.speed}
            min={SCADA_ANIM_LIMITS.speed.min}
            max={SCADA_ANIM_LIMITS.speed.max}
            step={0.1}
            unit="×"
            onChange={(speed) => onConfigChange({ [SCADA_ANIM_KEYS.speed]: speed })}
          />
          {area && (
            <>
              <div className="grid grid-cols-2 gap-x-2">
                <NumberControl
                  label={t(key('x'))}
                  value={settings.x}
                  min={SCADA_ANIM_LIMITS.position.min}
                  max={SCADA_ANIM_LIMITS.position.max}
                  step={0.5}
                  unit="%"
                  onChange={(value) => onConfigChange({ [SCADA_ANIM_KEYS.x]: value })}
                />
                <NumberControl
                  label={t(key('y'))}
                  value={settings.y}
                  min={SCADA_ANIM_LIMITS.position.min}
                  max={SCADA_ANIM_LIMITS.position.max}
                  step={0.5}
                  unit="%"
                  onChange={(value) => onConfigChange({ [SCADA_ANIM_KEYS.y]: value })}
                />
                <NumberControl
                  label={t(key(settings.effect === 'spin' ? 'diameter' : 'width'))}
                  value={settings.width}
                  min={SCADA_ANIM_LIMITS.size.min}
                  max={SCADA_ANIM_LIMITS.size.max}
                  step={0.5}
                  unit="%"
                  onChange={(value) => onConfigChange({ [SCADA_ANIM_KEYS.width]: value })}
                />
                {settings.effect !== 'spin' && (
                  <NumberControl
                    label={t(key('height'))}
                    value={settings.height}
                    min={SCADA_ANIM_LIMITS.size.min}
                    max={SCADA_ANIM_LIMITS.size.max}
                    step={0.5}
                    unit="%"
                    onChange={(value) => onConfigChange({ [SCADA_ANIM_KEYS.height]: value })}
                  />
                )}
              </div>
              <InspectorHint>{t(key('areaHint'))}</InspectorHint>
              {custom && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="w-full"
                  onClick={() => onConfigChange(Object.fromEntries(AREA_KEYS.map((name) => [name, undefined])))}
                >
                  {t(key('resetArea'))}
                </Button>
              )}
            </>
          )}
        </>
      )}
    </>
  )
}
