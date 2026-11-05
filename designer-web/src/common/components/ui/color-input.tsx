import * as React from 'react'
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
} from './color-input.utils'
import { FormField } from './form-field'
import { hasFieldChrome, joinIds, useFieldIds } from './form-field.utils'
import { Input, type InputProps } from './input'
import { Popover, PopoverContent, PopoverTrigger } from './popover'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

export interface ColorInputProps extends Omit<InputProps, 'type' | 'value' | 'onChange' | 'startIcon'> {
  value: string
  onValueChange: (value: string) => void
  /** Màu hiển thị trên ô chọn màu khi giá trị hiện tại không phải mã hex hợp lệ. */
  fallbackColor?: string
  /** Nhãn truy cập cho ô chọn màu (mặc định dùng `label` nếu là chuỗi). */
  pickerAriaLabel?: string
  /** Class bổ sung cho ô chọn màu (kích thước swatch). */
  swatchClassName?: string
  /** Hiển thị ô nhập phần trăm độ mờ (opacity) trực tiếp trên hàng. Mặc định là true. */
  showOpacity?: boolean
}

/** Ô chọn màu & độ mờ: swatch với checkerboard + popover chỉnh độ mờ & màu + ô nhập mã màu & % độ mờ. */
const ColorInput = React.forwardRef<HTMLInputElement, ColorInputProps>(
  (
    {
      value,
      onValueChange,
      fallbackColor = '#ffffff',
      pickerAriaLabel,
      swatchClassName,
      showOpacity = true,
      id,
      required,
      disabled,
      label,
      hint,
      error,
      labelPlacement,
      containerClassName,
      labelClassName,
      className,
      'aria-describedby': ariaDescribedBy,
      'aria-invalid': ariaInvalid,
      ...props
    },
    ref,
  ) => {
    const { t } = useTranslation()
    const withChrome = hasFieldChrome({ label, hint, error })
    const { controlId, hintId, errorId } = useFieldIds(id, { hint, error })
    const [popoverOpen, setPopoverOpen] = React.useState(false)

    const parsed = React.useMemo(() => parseColor(value, fallbackColor), [value, fallbackColor])
    const currentColorDisplay = React.useMemo(() => formatColor(parsed.hex, parsed.alpha), [parsed.hex, parsed.alpha])

    const [alphaInputText, setAlphaInputText] = React.useState<string>(() => String(parsed.alpha))

    React.useEffect(() => {
      setAlphaInputText(String(parsed.alpha))
    }, [parsed.alpha])

    const handleAlphaChange = React.useCallback(
      (nextAlpha: number) => {
        const clamped = Math.max(0, Math.min(100, Math.round(nextAlpha)))
        onValueChange(formatColor(parsed.hex, clamped))
      },
      [parsed.hex, onValueChange],
    )

    const handleColorChange = React.useCallback(
      (newHex: string) => {
        if (newHex === 'transparent') {
          onValueChange('#00000000')
          return
        }
        const targetAlpha = parsed.alpha === 0 ? 100 : parsed.alpha
        onValueChange(formatColor(newHex, targetAlpha))
      },
      [parsed.alpha, onValueChange],
    )

    const handleNativePickerChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      handleColorChange(event.target.value)
    }

    const hasEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window

    const handleEyeDropper = async () => {
      if (!hasEyeDropper) return
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const eyeDropper = new (window as any).EyeDropper()
        const result = await eyeDropper.open()
        if (result?.sRGBHex) {
          handleColorChange(result.sRGBHex)
        }
      } catch {
        // Người dùng hủy hút màu màn hình
      }
    }

    const triggerLabel =
      pickerAriaLabel ??
      (typeof label === 'string'
        ? `${label} - ${t('common.colorPicker.triggerAria', { defaultValue: 'Bảng màu' })}`
        : t('common.colorPicker.triggerAria', { defaultValue: 'Bảng màu' }))

    const row = (
      <div className={cn('flex min-w-0 items-center gap-1.5', !withChrome && containerClassName)}>
        <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              aria-label={triggerLabel}
              className={cn(
                'relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-input shadow-xs transition-colors hover:border-foreground/30 focus-visible:border-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
                swatchClassName,
              )}
              style={CHECKERBOARD_STYLE}
            >
              <span className="absolute inset-0 block" style={{ backgroundColor: currentColorDisplay }} />
              {parsed.alpha === 0 && (
                <span className="absolute inset-0 flex items-center justify-center text-2xs font-bold leading-none text-destructive">
                  /
                </span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-64 space-y-3 p-3 text-xs" align="start">
            {/* Header: xem trước màu hiện tại và mã hex */}
            <div className="flex items-center gap-2">
              <div
                className="relative h-8 w-9 shrink-0 overflow-hidden rounded-lg border border-input shadow-xs"
                style={CHECKERBOARD_STYLE}
              >
                <span className="absolute inset-0 block" style={{ backgroundColor: currentColorDisplay }} />
                {parsed.alpha === 0 && (
                  <span className="absolute inset-0 flex items-center justify-center text-3xs font-bold leading-none text-destructive">
                    /
                  </span>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-mono text-xs font-semibold text-foreground">
                  {currentColorDisplay.toUpperCase()}
                </span>
                <span className="text-3xs text-muted-foreground">
                  {parsed.alpha}% {t('common.colorPicker.opacity', { defaultValue: 'Độ mờ' }).toLowerCase()}
                </span>
              </div>
            </div>

            {/* Điều khiển độ mờ (Opacity Slider & Presets) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-foreground">
                <span>{t('common.colorPicker.opacity', { defaultValue: 'Độ mờ' })}</span>
                <span className="font-mono text-xs text-muted-foreground">{parsed.alpha}%</span>
              </div>
              <div
                className="relative h-5 w-full overflow-hidden rounded-md border border-input shadow-xs"
                style={CHECKERBOARD_STYLE}
              >
                <div
                  className="absolute inset-0"
                  style={{
                    background: `linear-gradient(to right, transparent, ${parsed.hex})`,
                  }}
                />
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={parsed.alpha}
                  onChange={(e) => handleAlphaChange(Number(e.target.value))}
                  aria-label={t('common.colorPicker.opacity', { defaultValue: 'Độ mờ' })}
                  className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                />
                <div
                  className="pointer-events-none absolute top-1/2 h-5 w-2 -translate-x-1/2 -translate-y-1/2 rounded-xs border border-background/80 bg-foreground/90 shadow-xs"
                  style={{ left: `${parsed.alpha}%` }}
                />
              </div>
              <div className="grid grid-cols-5 gap-1 pt-1">
                {OPACITY_PRESETS.map((presetAlpha) => (
                  <button
                    key={presetAlpha}
                    type="button"
                    onClick={() => handleAlphaChange(presetAlpha)}
                    className={cn(
                      'h-6 rounded-md border text-3xs font-medium transition-colors',
                      parsed.alpha === presetAlpha
                        ? 'border-primary bg-primary text-primary-foreground font-semibold'
                        : 'border-input bg-field text-muted-foreground hover:bg-field-hover hover:text-foreground',
                    )}
                  >
                    {presetAlpha}%
                  </button>
                ))}
              </div>
            </div>

            {/* Màu mẫu (Presets) */}
            <div className="space-y-1.5 border-t border-border/60 pt-2">
              <div className="text-2xs font-medium text-muted-foreground">
                {t('common.colorPicker.presets', { defaultValue: 'Màu mẫu' })}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {DEFAULT_COLOR_PRESETS.map((preset) => (
                  <SimpleTooltip key={preset.value} content={preset.label}>
                    <button
                      type="button"
                      aria-label={preset.label}
                      onClick={() => handleColorChange(preset.value)}
                      className={cn(
                        'relative h-6 w-6 cursor-pointer rounded-md border border-input shadow-xs transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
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

            {/* Bộ chọn màu hệ thống & Hút màu */}
            <div className="flex items-center gap-1.5 border-t border-border/60 pt-2">
              <SimpleTooltip content={t('common.colorPicker.systemPicker', { defaultValue: 'Chọn từ hệ thống' })}>
                <label className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-input bg-field px-2 py-1.5 text-xs font-medium text-foreground shadow-xs transition-colors hover:bg-field-hover">
                  <Palette size={13} className="text-muted-foreground" />
                  <span className="truncate text-2xs">
                    {t('common.colorPicker.systemPicker', { defaultValue: 'Màu hệ thống' })}
                  </span>
                  <input
                    type="color"
                    value={parsed.hex}
                    onChange={handleNativePickerChange}
                    className="sr-only"
                    tabIndex={-1}
                  />
                </label>
              </SimpleTooltip>
              {hasEyeDropper && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 shrink-0 border-input bg-field hover:bg-field-hover"
                  title={t('common.colorPicker.eyedropper', { defaultValue: 'Hút màu màn hình' })}
                  onClick={handleEyeDropper}
                >
                  <Pipette size={13} />
                </Button>
              )}
            </div>
          </PopoverContent>
        </Popover>

        {/* Ô nhập mã màu */}
        <Input
          ref={ref}
          id={withChrome ? controlId : id}
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          disabled={disabled}
          required={required}
          aria-invalid={errorId ? true : ariaInvalid}
          aria-describedby={joinIds(ariaDescribedBy, hintId, errorId)}
          placeholder="#000000"
          className={cn('h-8 flex-1 min-w-0 font-mono text-xs', className)}
          {...props}
        />

        {/* Ô chỉnh nhanh độ mờ (%) trên hàng */}
        {showOpacity && (
          <div className="relative flex h-8 w-14 shrink-0 items-center">
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              value={alphaInputText}
              onChange={(event) => {
                const text = event.target.value
                setAlphaInputText(text)
                if (text !== '') {
                  const num = Number(text)
                  if (!Number.isNaN(num)) {
                    handleAlphaChange(num)
                  }
                }
              }}
              onBlur={() => {
                setAlphaInputText(String(parsed.alpha))
              }}
              disabled={disabled}
              aria-label={
                typeof label === 'string'
                  ? `${label} ${t('common.colorPicker.opacity', { defaultValue: 'Độ mờ' })}`
                  : t('common.colorPicker.opacity', { defaultValue: 'Độ mờ' })
              }
              className="h-8 w-full rounded-lg border border-input bg-field pl-1.5 pr-4 text-right font-mono text-xs text-foreground shadow-xs transition-colors hover:border-foreground/30 focus-visible:border-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="pointer-events-none absolute right-1 select-none text-3xs text-muted-foreground">%</span>
          </div>
        )}
      </div>
    )

    if (!withChrome) return row

    return (
      <FormField
        label={label}
        hint={hint}
        error={error}
        required={required}
        labelPlacement={labelPlacement}
        labelClassName={labelClassName}
        htmlFor={controlId}
        hintId={hintId}
        errorId={errorId}
        className={containerClassName}
      >
        {row}
      </FormField>
    )
  },
)
ColorInput.displayName = 'ColorInput'

export { ColorInput }
