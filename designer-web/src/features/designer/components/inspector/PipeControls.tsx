import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import {
  PIPE_DEFAULTS,
  PIPE_FLOW_ANIMATIONS,
  PIPE_FLOW_MODES,
  PIPE_KEYS,
  PIPE_LIMITS,
  type PipeFlowAnimation,
  type PipeFlowMode,
  type PipeRenderStyle,
  type PipeSide,
} from '@/features/widgets/constants/flex-pipe.constants'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { pipeFlowModeOf, readPipeSettings } from '@/features/widgets/utils/flex-pipe.utils'
import { AnimationConditionEditor } from './AnimationConditionEditor'
import { InlineTagBinding } from './InlineTagBinding'
import {
  ColorControl,
  InspectorHint,
  NumberControl,
  SegmentedControl,
  SelectControl,
  ToggleControl,
} from './InspectorControls'

interface PipeControlsProps {
  widget: DesignerWidget
  projectId?: string
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
}

export function PipeControls({ widget, projectId, onChange, onConfigChange }: PipeControlsProps) {
  const { t } = useTranslation()
  const settings = readPipeSettings(widget.config)
  const mode = pipeFlowModeOf(widget)
  const { shape } = settings
  const straight = shape.kind === 'straight'
  const horizontal = straight && shape.sides.includes('left')
  const crossSize = Math.ceil(settings.diameter * (settings.flanges ? 1.4 : 1)) + 2
  const sideLabel = (side: PipeSide) => t(`designer.properties.pipeFlex.sides.${side}`)
  return (
    <>
      <SegmentedControl<PipeRenderStyle>
        label={t('designer.properties.pipeFlex.render')}
        value={settings.render}
        options={[
          { value: '3d', label: t('designer.properties.pipeFlex.render3d') },
          { value: 'flat', label: t('designer.properties.pipeFlex.renderFlat') },
        ]}
        onChange={(pipeRender) => onConfigChange({ [PIPE_KEYS.render]: pipeRender })}
      />
      <NumberControl
        label={t('designer.properties.pipeFlex.diameter')}
        value={settings.diameter}
        min={PIPE_LIMITS.diameter.min}
        max={PIPE_LIMITS.diameter.max}
        unit="px"
        onChange={(diameter) => onConfigChange({ [PIPE_KEYS.diameter]: diameter })}
      />
      {shape.kind === 'elbow' && (
        <NumberControl
          label={t('designer.properties.pipeFlex.bendRadius')}
          value={Math.round(settings.bendRadius)}
          min={PIPE_LIMITS.bendRadius.min}
          max={PIPE_LIMITS.bendRadius.max}
          unit="px"
          onChange={(bendRadius) => onConfigChange({ [PIPE_KEYS.bendRadius]: bendRadius })}
        />
      )}
      <ColorControl
        label={t('designer.properties.pipeFlex.color')}
        value={
          typeof widget.config[PIPE_KEYS.color] === 'string' ? (widget.config[PIPE_KEYS.color] as string) : undefined
        }
        fallback={PIPE_DEFAULTS.color}
        onChange={(color) => onConfigChange({ [PIPE_KEYS.color]: color })}
      />
      <ToggleControl
        label={t('designer.properties.pipeFlex.flanges')}
        value={settings.flanges}
        onChange={(flanges) => onConfigChange({ [PIPE_KEYS.flanges]: flanges })}
      />
      {straight && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="w-full"
          disabled={widget.locked === true}
          onClick={() => onChange(horizontal ? { height: crossSize } : { width: crossSize })}
        >
          {t('designer.properties.pipeFlex.fitFrame')}
        </Button>
      )}

      <div className="pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {t('designer.properties.pipeFlex.flow')}
      </div>
      <SegmentedControl<PipeFlowMode>
        label={t('designer.properties.pipeFlex.mode')}
        value={mode}
        options={PIPE_FLOW_MODES.map((value) => ({ value, label: t(`designer.properties.pipeFlex.modes.${value}`) }))}
        onChange={(flowMode) => onConfigChange({ [PIPE_KEYS.mode]: flowMode })}
      />
      <InspectorHint>{t(`designer.properties.pipeFlex.modeHints.${mode}`)}</InspectorHint>
      {mode === 'condition' && (
        <AnimationConditionEditor
          key={widget.id}
          widget={widget}
          property={PIPE_KEYS.flowing}
          projectId={projectId}
          onBindingsChange={(bindings) => onChange({ bindings })}
        />
      )}
      <SelectControl<PipeFlowAnimation>
        label={t('designer.properties.pipeFlex.animation')}
        value={settings.animation}
        options={PIPE_FLOW_ANIMATIONS.map((value) => ({
          value,
          label: t(`designer.properties.pipeFlex.animations.${value}`),
        }))}
        onChange={(flowAnimation) => onConfigChange({ [PIPE_KEYS.animation]: flowAnimation })}
      />
      {!straight && (
        <SelectControl<PipeSide>
          label={t('designer.properties.pipeFlex.inlet')}
          value={settings.inlet}
          options={shape.sides.map((side) => ({ value: side, label: sideLabel(side) }))}
          onChange={(inlet) => onConfigChange({ [PIPE_KEYS.inlet]: inlet })}
        />
      )}
      <ToggleControl
        label={t('designer.properties.pipeFlex.reverse')}
        value={widget.config[PIPE_KEYS.reverse] === true}
        onChange={(reverse) => onConfigChange({ [PIPE_KEYS.reverse]: reverse })}
      />
      <InlineTagBinding
        widget={widget}
        property={PIPE_KEYS.flowValue}
        label={t('designer.properties.pipeFlex.flowValue')}
        projectId={projectId}
        onBindingsChange={(bindings) => onChange({ bindings })}
      />
      <InspectorHint>{t('designer.properties.pipeFlex.flowValueHint')}</InspectorHint>
      <ColorControl
        label={t('designer.properties.pipeFlex.flowColor')}
        value={
          typeof widget.config[PIPE_KEYS.flowColor] === 'string'
            ? (widget.config[PIPE_KEYS.flowColor] as string)
            : undefined
        }
        fallback={PIPE_DEFAULTS.flowColor}
        onChange={(flowColor) => onConfigChange({ [PIPE_KEYS.flowColor]: flowColor })}
      />
      <NumberControl
        label={t('designer.properties.pipeFlex.speed')}
        value={settings.speed}
        min={PIPE_LIMITS.speed.min}
        max={PIPE_LIMITS.speed.max}
        step={5}
        unit="px/s"
        onChange={(speed) => onConfigChange({ [PIPE_KEYS.speed]: speed })}
      />
      <NumberControl
        label={t('designer.properties.pipeFlex.size')}
        value={Math.round(settings.size * 100)}
        min={PIPE_LIMITS.size.min}
        max={PIPE_LIMITS.size.max}
        step={5}
        unit="%"
        onChange={(size) => onConfigChange({ [PIPE_KEYS.size]: size })}
      />
      <NumberControl
        label={t('designer.properties.pipeFlex.spacing')}
        value={Math.round((settings.spacing / settings.diameter) * 10) / 10}
        min={PIPE_LIMITS.spacing.min}
        max={PIPE_LIMITS.spacing.max}
        step={0.5}
        onChange={(spacing) => onConfigChange({ [PIPE_KEYS.spacing]: spacing })}
      />
      <ToggleControl
        label={t('designer.properties.pipeFlex.fluidFill')}
        value={settings.fluidFill}
        onChange={(fluidFill) => onConfigChange({ [PIPE_KEYS.fluidFill]: fluidFill })}
      />
      <InspectorHint>{t('designer.properties.pipeFlex.bindHint')}</InspectorHint>
    </>
  )
}
