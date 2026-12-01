import { Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  formatGradientPaint,
  type GradientPaint,
  type GradientStop,
} from '@/common/utils/color-paint.utils'
import { cn } from '@/utils/cn'
import { Button } from './button'
import { CHECKERBOARD_STYLE, parseColor } from './color-input.utils'
import { Tabs, TabsList, TabsTrigger } from './tabs'
import { ToggleGroup, ToggleGroupItem } from './toggle-group'
import { SimpleTooltip } from './tooltip'

export type PaintMode = 'solid' | 'linear' | 'radial'

const MIN_STOPS = 2
const ANGLE_PRESETS = [0, 45, 90, 135, 180, 270] as const

const GRADIENT_PRESETS: ReadonlyArray<{ label: string; stops: GradientStop[]; angle: number }> = [
  {
    label: 'Sky',
    angle: 135,
    stops: [
      { color: '#2563eb', position: 0 },
      { color: '#0ea5e9', position: 100 },
    ],
  },
  {
    label: 'Emerald',
    angle: 135,
    stops: [
      { color: '#10b981', position: 0 },
      { color: '#059669', position: 100 },
    ],
  },
  {
    label: 'Amber',
    angle: 135,
    stops: [
      { color: '#f59e0b', position: 0 },
      { color: '#ef4444', position: 100 },
    ],
  },
  {
    label: 'Slate',
    angle: 180,
    stops: [
      { color: '#334155', position: 0 },
      { color: '#0f172a', position: 100 },
    ],
  },
  {
    label: 'Violet',
    angle: 135,
    stops: [
      { color: '#8b5cf6', position: 0 },
      { color: '#ec4899', position: 100 },
    ],
  },
  {
    label: 'Steel',
    angle: 90,
    stops: [
      { color: '#e2e8f0', position: 0 },
      { color: '#94a3b8', position: 50 },
      { color: '#475569', position: 100 },
    ],
  },
]

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Shared `Solid | Linear | Radial` tab bar placed at the top of paint popovers. */
export function PaintModeTabs({
  mode,
  onModeChange,
  disabled,
}: {
  mode: PaintMode
  onModeChange: (mode: PaintMode) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <Tabs value={mode} onValueChange={(next) => onModeChange(next as PaintMode)}>
      <TabsList
        aria-label={t('common.colorPicker.mode', { defaultValue: 'Kiểu tô màu' })}
        className="grid w-full grid-cols-3 gap-0.5 rounded-lg bg-muted/60 p-0.5"
      >
        {(['solid', 'linear', 'radial'] as const).map((tab) => (
          <TabsTrigger
            key={tab}
            value={tab}
            disabled={disabled}
            className="h-6 rounded-md px-1.5 text-2xs font-medium text-muted-foreground hover:text-foreground data-[state=active]:bg-background data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:shadow-xs"
          >
            {t(`common.colorPicker.${tab}`)}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

export interface GradientPaintPanelProps {
  gradient: GradientPaint
  onChange: (gradient: GradientPaint) => void
  disabled?: boolean
}

/**
 * Shared Linear / Radial gradient editor used inside `ColorInput` and `FigmaColorPill` popovers.
 * Stop colours use native colour pickers + hex inputs (never nested gradients) to avoid circular imports.
 */
export function GradientPaintPanel({ gradient, onChange, disabled }: GradientPaintPanelProps) {
  const { t } = useTranslation()
  const previewCss = formatGradientPaint(gradient)
  const canRemoveStop = gradient.stops.length > MIN_STOPS

  const updateStop = (index: number, patch: Partial<GradientStop>) => {
    const nextStops = gradient.stops.map((stop, idx) => (idx === index ? { ...stop, ...patch } : stop))
    onChange({ ...gradient, stops: nextStops })
  }

  const addStop = () => {
    const last = gradient.stops[gradient.stops.length - 1]
    onChange({
      ...gradient,
      stops: [...gradient.stops, { color: last?.color ?? '#94a3b8', position: 50 }],
    })
  }

  const removeStop = (index: number) => {
    if (!canRemoveStop) return
    onChange({
      ...gradient,
      stops: gradient.stops.filter((_, idx) => idx !== index),
    })
  }

  return (
    <div className="space-y-3">
      {/* Live preview bar over checkerboard */}
      <div
        className="relative h-8 w-full overflow-hidden rounded-lg border border-input shadow-xs"
        style={CHECKERBOARD_STYLE}
      >
        <div className="absolute inset-0" style={{ background: previewCss }} />
      </div>

      {/* Linear controls: angle slider, number input and presets */}
      {gradient.type === 'linear' ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-2xs font-medium text-foreground">
              {t('common.colorPicker.angle', { defaultValue: 'Góc' })}
            </span>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={-360}
                max={360}
                step={1}
                disabled={disabled}
                aria-label={t('common.colorPicker.angle', { defaultValue: 'Góc' })}
                value={Math.round(gradient.angle)}
                onChange={(event) => {
                  const num = Number(event.target.value)
                  if (Number.isFinite(num)) onChange({ ...gradient, angle: clamp(num, -360, 360) })
                }}
                className="h-6 w-14 rounded-md border border-input bg-field px-1.5 text-right font-mono text-xs text-foreground outline-none focus:border-primary"
              />
              <span className="font-mono text-2xs text-muted-foreground">°</span>
            </div>
          </div>
          <div className="grid grid-cols-6 gap-1">
            {ANGLE_PRESETS.map((deg) => (
              <button
                key={deg}
                type="button"
                disabled={disabled}
                onClick={() => onChange({ ...gradient, angle: deg })}
                className={cn(
                  'h-6 rounded-md border text-3xs font-medium transition-colors',
                  Math.round(gradient.angle) === deg
                    ? 'border-primary bg-primary font-semibold text-primary-foreground'
                    : 'border-input bg-field text-muted-foreground hover:bg-field-hover hover:text-foreground',
                )}
              >
                {deg}°
              </button>
            ))}
          </div>
        </div>
      ) : (
        /* Radial controls: shape + center X/Y */
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-2xs font-medium text-foreground">
              {t('common.colorPicker.shape', { defaultValue: 'Hình dạng' })}
            </span>
            <ToggleGroup
              type="single"
              value={gradient.shape}
              onValueChange={(next) => {
                if (next === 'circle' || next === 'ellipse') onChange({ ...gradient, shape: next })
              }}
              aria-label={t('common.colorPicker.shape', { defaultValue: 'Hình dạng' })}
              className="grid grid-cols-2 gap-0.5 rounded-md bg-muted/60 p-0.5"
            >
              {(['circle', 'ellipse'] as const).map((shape) => (
                <ToggleGroupItem
                  key={shape}
                  value={shape}
                  disabled={disabled}
                  className="h-6 rounded-sm px-2 text-3xs font-medium text-muted-foreground shadow-none data-[state=on]:bg-background data-[state=on]:font-semibold data-[state=on]:text-foreground data-[state=on]:shadow-xs"
                >
                  {t(`common.colorPicker.${shape}`)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center justify-between gap-1 text-2xs text-muted-foreground">
              <span>{t('common.colorPicker.centerX', { defaultValue: 'Tâm X' })}</span>
              <span className="flex items-center gap-0.5">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  disabled={disabled}
                  aria-label={t('common.colorPicker.centerX', { defaultValue: 'Tâm X' })}
                  value={Math.round(gradient.centerX)}
                  onChange={(event) => {
                    const num = Number(event.target.value)
                    if (Number.isFinite(num)) onChange({ ...gradient, centerX: clamp(num, 0, 100) })
                  }}
                  className="h-6 w-12 rounded-md border border-input bg-field px-1 text-right font-mono text-xs text-foreground outline-none focus:border-primary"
                />
                <span className="font-mono text-3xs">%</span>
              </span>
            </label>
            <label className="flex items-center justify-between gap-1 text-2xs text-muted-foreground">
              <span>{t('common.colorPicker.centerY', { defaultValue: 'Tâm Y' })}</span>
              <span className="flex items-center gap-0.5">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  disabled={disabled}
                  aria-label={t('common.colorPicker.centerY', { defaultValue: 'Tâm Y' })}
                  value={Math.round(gradient.centerY)}
                  onChange={(event) => {
                    const num = Number(event.target.value)
                    if (Number.isFinite(num)) onChange({ ...gradient, centerY: clamp(num, 0, 100) })
                  }}
                  className="h-6 w-12 rounded-md border border-input bg-field px-1 text-right font-mono text-xs text-foreground outline-none focus:border-primary"
                />
                <span className="font-mono text-3xs">%</span>
              </span>
            </label>
          </div>
        </div>
      )}

      {/* Stops editor */}
      <div className="space-y-1.5 border-t border-border/60 pt-2">
        <div className="flex items-center justify-between">
          <span className="text-2xs font-medium text-muted-foreground">
            {t('common.colorPicker.stops', { defaultValue: 'Điểm dừng màu' })}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={disabled}
            onClick={addStop}
            className="h-6 gap-1 px-1.5 text-2xs"
          >
            <Plus size={11} />
            {t('common.colorPicker.addStop', { defaultValue: 'Thêm điểm' })}
          </Button>
        </div>

        <div className="max-h-36 space-y-1.5 overflow-y-auto pr-0.5">
          {gradient.stops.map((stop, index) => {
            const pickerHex = parseColor(stop.color, '#000000').hex
            return (
              <div key={index} className="flex items-center gap-1.5">
                <label
                  className="relative h-6 w-6 shrink-0 cursor-pointer overflow-hidden rounded-md border border-input shadow-2xs"
                  style={CHECKERBOARD_STYLE}
                >
                  <span className="absolute inset-0 block" style={{ backgroundColor: stop.color }} />
                  <input
                    type="color"
                    disabled={disabled}
                    aria-label={`${t('common.colorPicker.stopColor', { defaultValue: 'Màu điểm dừng' })} ${index + 1}`}
                    value={pickerHex}
                    onChange={(event) => updateStop(index, { color: event.target.value })}
                    className="sr-only"
                  />
                </label>
                <input
                  type="text"
                  disabled={disabled}
                  aria-label={`${t('common.colorPicker.stopColor', { defaultValue: 'Màu điểm dừng' })} hex ${index + 1}`}
                  value={stop.color}
                  onChange={(event) => updateStop(index, { color: event.target.value })}
                  className="h-6 min-w-0 flex-1 rounded-md border border-input bg-field px-1.5 font-mono text-2xs text-foreground outline-none focus:border-primary"
                />
                <div className="relative flex h-6 w-13 shrink-0 items-center">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    disabled={disabled}
                    aria-label={`${t('common.colorPicker.stopPosition', { defaultValue: 'Vị trí' })} ${index + 1}`}
                    value={Math.round(stop.position)}
                    onChange={(event) => {
                      const num = Number(event.target.value)
                      if (Number.isFinite(num)) updateStop(index, { position: clamp(num, 0, 100) })
                    }}
                    className="h-6 w-full rounded-md border border-input bg-field pl-1 pr-3.5 text-right font-mono text-2xs text-foreground outline-none focus:border-primary [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <span className="pointer-events-none absolute right-1 select-none font-mono text-3xs text-muted-foreground">
                    %
                  </span>
                </div>
                <SimpleTooltip content={t('common.colorPicker.removeStop', { defaultValue: 'Xóa điểm' })}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={disabled || !canRemoveStop}
                    aria-label={`${t('common.colorPicker.removeStop', { defaultValue: 'Xóa điểm' })} ${index + 1}`}
                    onClick={() => removeStop(index)}
                    className="h-6 w-6 shrink-0 text-muted-foreground hover:text-foreground"
                  >
                    <Trash2 size={11} />
                  </Button>
                </SimpleTooltip>
              </div>
            )
          })}
        </div>
      </div>

      {/* Quick gradient presets */}
      <div className="space-y-1.5 border-t border-border/60 pt-2">
        <div className="text-2xs font-medium text-muted-foreground">
          {t('common.colorPicker.gradientPresets', { defaultValue: 'Gradient mẫu' })}
        </div>
        <div className="grid grid-cols-6 gap-1">
          {GRADIENT_PRESETS.map((preset) => {
            const candidate: GradientPaint =
              gradient.type === 'radial'
                ? { type: 'radial', shape: gradient.shape, centerX: gradient.centerX, centerY: gradient.centerY, stops: preset.stops }
                : { type: 'linear', angle: preset.angle, stops: preset.stops }
            const css = formatGradientPaint(candidate)
            return (
              <SimpleTooltip key={preset.label} content={preset.label}>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={preset.label}
                  onClick={() => onChange(candidate)}
                  className="h-6 w-full cursor-pointer rounded-md border border-input shadow-xs transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-50"
                  style={{ background: css }}
                />
              </SimpleTooltip>
            )
          })}
        </div>
      </div>
    </div>
  )
}
