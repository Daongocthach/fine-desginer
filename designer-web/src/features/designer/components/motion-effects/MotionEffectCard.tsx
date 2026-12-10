import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, TriangleAlert, X } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Slider } from '@/common/components/ui/slider'
import type { WidgetConfig } from '@/features/widgets/types'
import { cn } from '@/utils/cn'
import { FigmaNumberField } from '../FigmaField'
import { CompactSelect, InspectorHint, SegmentedControl } from '../inspector/InspectorControls'
import { InspectorIconButton } from '../inspector/InspectorButtons'
import { TagPicker } from '../TagPicker'
import type { TagOption } from '../../utils/tag-picker.utils'
import {
  BLINK_SPEEDS,
  conditionNeedsValue,
  MOTION_CONDITIONS,
  motionEffectDef,
  speedOf,
  SPIN_SPEEDS,
  type MotionCondition,
  type MotionEffectKind,
  type MotionEffectMode,
  type MotionEffectSettings,
  type MotionSpeed,
} from '../../utils/motion-effects.utils'
import { MotionEffectIcon } from './MotionEffectIcon'
import { MotionEffectPreview } from './MotionEffectPreview'
import { motionEffectOutput, motionEffectResultText } from '../../utils/motion-effect-output.utils'

export interface MotionEffectCardProps {
  projectId?: string
  kind: MotionEffectKind
  /** Tag driving the effect; absent while the card is a draft. */
  tagId?: string
  settings: MotionEffectSettings
  tags: readonly TagOption[]
  tagById: Map<string, TagOption>
  config: WidgetConfig
  disabled: boolean
  onTag: (tagId: string) => void
  onSettings: (next: MotionEffectSettings) => void
  onConfigChange?: (patch: WidgetConfig) => void
  onRemove: () => void
}

const P = 'designer.binding.motion'

/** Sample range of the "try a value" slider for the current settings. */
function sampleRange(kind: MotionEffectKind, settings: MotionEffectSettings): [number, number, number] {
  if (settings.mode === 'range') {
    const low = Math.min(settings.inputFrom, settings.inputTo)
    const high = Math.max(settings.inputFrom, settings.inputTo)
    const span = high - low || 1
    return [low - span * 0.1, high + span * 0.1, span / 100]
  }
  if (settings.mode === 'when') {
    const top = Math.max(100, Math.abs(settings.conditionValue) * 2)
    return [Math.min(0, settings.conditionValue - 10), top, 1]
  }
  if (kind === 'rotate') return [-360, 360, 1]
  if (kind === 'scale' || kind === 'opacity') return [0, kind === 'scale' ? 2 : 1, 0.05]
  return [-200, 200, 1]
}

/**
 * One motion effect of a widget, written as a sentence: the tag, when or how
 * it drives the effect, speed for blink / spin, and a "try a value" slider
 * with a small live preview.
 */
export function MotionEffectCard({
  projectId,
  kind,
  tagId,
  settings,
  tags,
  tagById,
  config,
  disabled,
  onTag,
  onSettings,
  onConfigChange,
  onRemove,
}: MotionEffectCardProps) {
  const { t } = useTranslation()
  const def = motionEffectDef(kind)
  const label = t(`${P}.kinds.${kind}`)
  const tag = tagId ? tagById.get(tagId) : undefined
  const missing = Boolean(tagId && !tag && tags.length > 0)
  const onOff = def.unit === ''
  const set = (patch: Partial<MotionEffectSettings>) => onSettings({ ...settings, ...patch })
  const [min, max, step] = sampleRange(kind, settings)
  const binaryTest = settings.mode === 'when' && (settings.condition === 'on' || settings.condition === 'off')
  const [sample, setSample] = useState<number | null>(null)
  const sampleValue =
    sample ?? (binaryTest ? 1 : settings.mode === 'range' ? (settings.inputFrom + settings.inputTo) / 2 : max / 2)
  const output = motionEffectOutput(kind, settings, sampleValue)
  const blinkPeriod = typeof config.blinkPeriodMs === 'number' ? config.blinkPeriodMs : BLINK_SPEEDS.normal
  const spinPeriod = typeof config.spinPeriodMs === 'number' ? config.spinPeriodMs : SPIN_SPEEDS.normal
  const moveRange = Math.max(
    Math.abs(settings.outputFrom),
    Math.abs(settings.outputTo),
    Math.abs(settings.onValue),
    settings.mode === 'direct' ? Math.abs(max) : 1,
  )
  const number = (value: number, onChange: (value: number) => void, ariaLabel: string, unit?: string) => (
    <FigmaNumberField
      ariaLabel={ariaLabel}
      value={value}
      unit={unit}
      disabled={disabled}
      onChange={onChange}
      className="min-w-0 flex-1"
    />
  )
  const speedOptions = (['slow', 'normal', 'fast'] as const).map((value) => ({
    value,
    label: t(`${P}.speeds.${value}`),
  }))

  return (
    <li
      className="space-y-2 rounded-lg border border-border/70 bg-card/60 p-2"
      role="group"
      aria-label={label}
      data-motion-effect={kind}
    >
      <div className="flex items-center gap-1.5">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <MotionEffectIcon kind={kind} size={13} />
        </span>
        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">{label}</span>
        <InspectorIconButton
          tone="danger"
          aria-label={t(`${P}.removeOf`, { effect: label })}
          title={t(`${P}.remove`)}
          onClick={onRemove}
          disabled={disabled}
        >
          <X size={13} />
        </InspectorIconButton>
      </div>

      <div className="flex items-center gap-1.5">
        <span className="w-16 shrink-0 text-2xs text-muted-foreground">{t(`${P}.tag`)}</span>
        <TagPicker
          projectId={projectId}
          tags={tags}
          value={tagId}
          disabled={disabled}
          className="min-w-0 flex-1"
          onChange={onTag}
          trigger={
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={disabled}
              aria-label={t(`${P}.pickTag`)}
              className={cn(
                'flex h-7 w-full min-w-0 items-center justify-start gap-1 rounded-md border px-2 text-left text-xs font-normal active:scale-100',
                !tagId && 'border-dashed border-primary/60 bg-primary/5 text-primary hover:bg-primary/10',
                tagId && !missing && 'border-primary/30 bg-primary/5 text-foreground hover:border-primary/60',
                missing && 'border-destructive/50 bg-destructive/5 text-destructive',
              )}
            >
              {!tagId && <Plus size={12} aria-hidden="true" className="shrink-0" />}
              {missing && <TriangleAlert size={12} aria-hidden="true" className="shrink-0" />}
              <span className="truncate font-medium">
                {!tagId ? t(`${P}.pickTag`) : missing ? t('designer.problems.missingTag') : (tag?.name ?? tagId)}
              </span>
            </Button>
          }
        />
      </div>

      {def.modes.length > 1 && (
        <div className="flex items-center gap-1.5">
          <span className="w-16 shrink-0 text-2xs text-muted-foreground">{t(`${P}.mode`)}</span>
          <CompactSelect<MotionEffectMode>
            label={t(`${P}.mode`)}
            value={settings.mode}
            disabled={disabled}
            className="h-7 flex-1"
            options={def.modes.map((mode) => ({ value: mode, label: t(`${P}.modes.${mode}`) }))}
            onChange={(mode) => set({ mode })}
          />
        </div>
      )}

      {settings.mode === 'when' && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <span className="w-16 shrink-0 text-2xs text-muted-foreground">{t(`${P}.when`)}</span>
            <CompactSelect<MotionCondition>
              label={t(`${P}.when`)}
              value={settings.condition}
              disabled={disabled}
              className="h-7 flex-1"
              options={MOTION_CONDITIONS.map((value) => ({ value, label: t(`${P}.conditions.${value}`) }))}
              onChange={(condition) => set({ condition })}
            />
            {conditionNeedsValue(settings.condition) && (
              <div className="w-16 shrink-0">
                {number(settings.conditionValue, (conditionValue) => set({ conditionValue }), t(`${P}.conditionValue`))}
              </div>
            )}
          </div>
          {!onOff && (
            <div className="flex items-center gap-1.5">
              <span className="w-16 shrink-0 text-2xs text-muted-foreground">{t(`${P}.onValue.${kind}`)}</span>
              {number(settings.onValue, (onValue) => set({ onValue }), t(`${P}.onValue.${kind}`), def.unit)}
            </div>
          )}
          {!onOff && <InspectorHint>{t(`${P}.otherwise`)}</InspectorHint>}
        </div>
      )}

      {settings.mode === 'range' && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <span className="w-16 shrink-0 text-2xs text-muted-foreground">{t(`${P}.tagFrom`)}</span>
            {number(settings.inputFrom, (inputFrom) => set({ inputFrom }), t(`${P}.tagFrom`))}
            <span className="shrink-0 text-2xs text-muted-foreground">{t(`${P}.to`)}</span>
            {number(settings.inputTo, (inputTo) => set({ inputTo }), `${t(`${P}.tagFrom`)} ${t(`${P}.to`)}`)}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-16 shrink-0 text-2xs text-muted-foreground">{t(`${P}.effectFrom.${kind}`)}</span>
            {number(settings.outputFrom, (outputFrom) => set({ outputFrom }), t(`${P}.effectFrom.${kind}`), def.unit)}
            <span className="shrink-0 text-2xs text-muted-foreground">{t(`${P}.to`)}</span>
            {number(
              settings.outputTo,
              (outputTo) => set({ outputTo }),
              `${t(`${P}.effectFrom.${kind}`)} ${t(`${P}.to`)}`,
              def.unit,
            )}
          </div>
          {settings.inputFrom === settings.inputTo ? (
            <p className="text-3xs text-warning">{t('designer.binding.guide.invalidRange')}</p>
          ) : (
            <InspectorHint>{t(`${P}.rangeHelp`)}</InspectorHint>
          )}
        </div>
      )}

      {settings.mode === 'direct' && <InspectorHint>{t(`${P}.directHelp.${kind}`)}</InspectorHint>}
      {settings.mode !== 'direct' &&
        (kind === 'moveX' || kind === 'moveY' || kind === 'scale' || kind === 'opacity') && (
          <InspectorHint>{t(`${P}.hint.${kind}`)}</InspectorHint>
        )}

      {kind === 'blink' && (
        <SegmentedControl<MotionSpeed>
          label={t(`${P}.speed`)}
          value={speedOf(BLINK_SPEEDS, config.blinkPeriodMs)}
          options={speedOptions}
          onChange={(speed) => onConfigChange?.({ blinkPeriodMs: BLINK_SPEEDS[speed] })}
        />
      )}
      {kind === 'spin' && (
        <>
          <SegmentedControl<MotionSpeed>
            label={t(`${P}.speed`)}
            value={speedOf(SPIN_SPEEDS, config.spinPeriodMs)}
            options={speedOptions}
            onChange={(speed) => onConfigChange?.({ spinPeriodMs: SPIN_SPEEDS[speed] })}
          />
          <SegmentedControl<'cw' | 'ccw'>
            label={t(`${P}.direction`)}
            value={config.spinReverse === true ? 'ccw' : 'cw'}
            options={(['cw', 'ccw'] as const).map((value) => ({
              value,
              label: t(`${P}.directions.${value}`),
              title: t(`${P}.directionsHelp.${value}`),
            }))}
            onChange={(direction) => onConfigChange?.({ spinReverse: direction === 'ccw' ? true : undefined })}
          />
        </>
      )}

      <div className="space-y-1.5 rounded-md bg-muted/40 p-1.5">
        <p className="text-2xs font-medium text-muted-foreground">{t(`${P}.test`)}</p>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 space-y-1.5">
            {binaryTest ? (
              <SegmentedControl<'0' | '1'>
                label={t(`${P}.test`)}
                hideLabel
                value={sampleValue ? '1' : '0'}
                options={[
                  { value: '0', label: t(`${P}.testOff`) },
                  { value: '1', label: t(`${P}.testOn`) },
                ]}
                onChange={(value) => setSample(Number(value))}
              />
            ) : (
              <>
                <Slider
                  aria-label={t(`${P}.test`)}
                  min={min}
                  max={max}
                  step={step}
                  value={[Math.min(max, Math.max(min, sampleValue))]}
                  onValueChange={([value]) => setSample(Number(value.toFixed(4)))}
                />
                <p className="font-mono text-2xs text-foreground">
                  {t(`${P}.testValue`, { value: Number(sampleValue.toFixed(2)) })}
                </p>
              </>
            )}
            <p className="text-2xs text-foreground">
              <span className="text-muted-foreground">{t(`${P}.result`)}: </span>
              <span className="font-semibold" data-testid="motion-result">
                {motionEffectResultText(t, kind, output)}
              </span>
            </p>
          </div>
          <MotionEffectPreview
            kind={kind}
            output={output}
            moveRange={moveRange}
            periodMs={kind === 'blink' ? blinkPeriod : spinPeriod}
            reverse={config.spinReverse === true}
          />
        </div>
      </div>
    </li>
  )
}
