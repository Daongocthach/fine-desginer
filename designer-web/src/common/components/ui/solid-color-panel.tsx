import { Palette, Pipette } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'
import { Button } from './button'
import {
  CHECKERBOARD_STYLE,
  DEFAULT_COLOR_PRESETS,
  OPACITY_PRESETS,
  formatColor,
  parseColor,
  type ParsedColor,
} from './color-input.utils'
import { SimpleTooltip } from './tooltip'

export interface SolidColorPanelProps {
  /** Current solid colour string (or fallback when empty). */
  value: string
  fallbackColor?: string
  /** Optional explicit alpha (0..100) overriding the alpha parsed from `value`. */
  alphaOverride?: number
  /** When provided, renders the opacity slider and quick-opacity presets. */
  onAlphaChange?: (alphaPct: number) => void
  onColorChange: (hexOrTransparent: string) => void
  disabled?: boolean
}

/** Shared solid colour editor body used inside `ColorInput` and `FigmaColorPill` popovers. */
export function SolidColorPanel({
  value,
  fallbackColor = '#ffffff',
  alphaOverride,
  onAlphaChange,
  onColorChange,
  disabled,
}: SolidColorPanelProps) {
  const { t } = useTranslation()
  const baseParsed: ParsedColor = parseColor(value, fallbackColor)
  const alpha = alphaOverride !== undefined ? Math.max(0, Math.min(100, Math.round(alphaOverride))) : baseParsed.alpha
  const currentColorDisplay = formatColor(baseParsed.hex, alpha)
  const hasEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window

  const handleEyeDropper = async () => {
    if (!hasEyeDropper || disabled) return
    try {
      const ctor = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex?: string }> } })
        .EyeDropper
      if (!ctor) return
      const result = await new ctor().open()
      if (result?.sRGBHex) onColorChange(result.sRGBHex)
    } catch {
      // User cancelled eyedropper
    }
  }

  return (
    <div className="space-y-3">
      {/* Header: preview swatch and current colour readout */}
      <div className="flex items-center gap-2">
        <div
          className="relative h-8 w-9 shrink-0 overflow-hidden rounded-lg border border-input shadow-xs"
          style={CHECKERBOARD_STYLE}
        >
          <span className="absolute inset-0 block" style={{ backgroundColor: currentColorDisplay }} />
          {alpha === 0 && (
            <span className="absolute inset-0 flex items-center justify-center text-3xs font-bold leading-none text-destructive">
              /
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-mono text-xs font-semibold text-foreground">
            {currentColorDisplay.toUpperCase()}
          </span>
          {onAlphaChange && (
            <span className="text-3xs text-muted-foreground">
              {alpha}% {t('common.colorPicker.opacity', { defaultValue: 'Độ mờ' }).toLowerCase()}
            </span>
          )}
        </div>
      </div>

      {/* Opacity Slider & Presets */}
      {onAlphaChange && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-foreground">
            <span>{t('common.colorPicker.opacity', { defaultValue: 'Độ mờ' })}</span>
            <span className="font-mono text-xs text-muted-foreground">{alpha}%</span>
          </div>
          <div
            className="relative h-5 w-full overflow-hidden rounded-md border border-input shadow-xs"
            style={CHECKERBOARD_STYLE}
          >
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(to right, transparent, ${baseParsed.hex})`,
              }}
            />
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              disabled={disabled}
              value={alpha}
              onChange={(event) => onAlphaChange(Number(event.target.value))}
              aria-label={t('common.colorPicker.opacity', { defaultValue: 'Độ mờ' })}
              className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            />
            <div
              className="pointer-events-none absolute top-1/2 h-5 w-2 -translate-x-1/2 -translate-y-1/2 rounded-xs border border-background/80 bg-foreground/90 shadow-xs"
              style={{ left: `${alpha}%` }}
            />
          </div>
          <div className="grid grid-cols-5 gap-1 pt-1">
            {OPACITY_PRESETS.map((presetAlpha) => (
              <button
                key={presetAlpha}
                type="button"
                disabled={disabled}
                onClick={() => onAlphaChange(presetAlpha)}
                className={cn(
                  'h-6 rounded-md border text-3xs font-medium transition-colors',
                  alpha === presetAlpha
                    ? 'border-primary bg-primary font-semibold text-primary-foreground'
                    : 'border-input bg-field text-muted-foreground hover:bg-field-hover hover:text-foreground',
                )}
              >
                {presetAlpha}%
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Curated color presets */}
      <div className="space-y-1.5 border-t border-border/60 pt-2">
        <div className="text-2xs font-medium text-muted-foreground">
          {t('common.colorPicker.presets', { defaultValue: 'Màu mẫu' })}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {DEFAULT_COLOR_PRESETS.map((preset) => (
            <SimpleTooltip key={preset.value} content={preset.label}>
              <button
                type="button"
                disabled={disabled}
                aria-label={preset.label}
                onClick={() => onColorChange(preset.value)}
                className={cn(
                  'relative h-6 w-6 cursor-pointer rounded-md border border-input shadow-xs transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-50',
                  preset.value === 'transparent' && 'overflow-hidden',
                )}
                style={preset.value === 'transparent' ? CHECKERBOARD_STYLE : { backgroundColor: preset.value }}
              >
                {preset.value === 'transparent' && (
                  <span className="absolute inset-0 flex items-center justify-center text-3xs font-bold leading-none text-destructive">
                    /
                  </span>
                )}
              </button>
            </SimpleTooltip>
          ))}
        </div>
      </div>

      {/* System color picker & eyedropper */}
      <div className="flex items-center gap-1.5 border-t border-border/60 pt-2">
        <SimpleTooltip content={t('common.colorPicker.systemPicker', { defaultValue: 'Chọn từ hệ thống' })}>
          <label className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-input bg-field px-2 py-1.5 text-xs font-medium text-foreground shadow-xs transition-colors hover:bg-field-hover">
            <Palette size={13} className="text-muted-foreground" />
            <span className="truncate text-2xs">
              {t('common.colorPicker.systemPicker', { defaultValue: 'Màu hệ thống' })}
            </span>
            <input
              type="color"
              disabled={disabled}
              value={baseParsed.hex}
              onChange={(event) => onColorChange(event.target.value)}
              className="sr-only"
              tabIndex={-1}
            />
          </label>
        </SimpleTooltip>
        {hasEyeDropper && (
          <SimpleTooltip content={t('common.colorPicker.eyedropper', { defaultValue: 'Hút màu màn hình' })}>
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={disabled}
              className="h-7 w-7 shrink-0 border-input bg-field hover:bg-field-hover"
              aria-label={t('common.colorPicker.eyedropper', { defaultValue: 'Hút màu màn hình' })}
              onClick={() => void handleEyeDropper()}
            >
              <Pipette size={13} />
            </Button>
          </SimpleTooltip>
        )}
      </div>
    </div>
  )
}
