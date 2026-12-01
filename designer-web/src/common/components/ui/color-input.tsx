import * as React from 'react'
import { useTranslation } from 'react-i18next'
import {
  defaultGradientPaint,
  formatGradientPaint,
  gradientSummaryLabel,
  parseGradientPaint,
  paintFallbackColor,
  type GradientPaint,
} from '@/common/utils/color-paint.utils'
import { cn } from '@/utils/cn'
import { CHECKERBOARD_STYLE, formatColor, parseColor } from './color-input.utils'
import { FormField } from './form-field'
import { hasFieldChrome, joinIds, useFieldIds } from './form-field.utils'
import { GradientPaintPanel, PaintModeTabs, type PaintMode } from './gradient-paint-panel'
import { Input, type InputProps } from './input'
import { Popover, PopoverContent, PopoverTrigger } from './popover'
import { SolidColorPanel } from './solid-color-panel'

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
  /** Cho phép chọn màu gradient (Linear / Radial). Mặc định là true. */
  allowGradient?: boolean
}

/** Ô chọn màu & độ mờ (hỗ trợ màu đặc và gradient Linear/Radial). */
const ColorInput = React.forwardRef<HTMLInputElement, ColorInputProps>(
  (
    {
      value,
      onValueChange,
      fallbackColor = '#ffffff',
      pickerAriaLabel,
      swatchClassName,
      showOpacity = true,
      allowGradient = true,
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

    const parsedGradient = React.useMemo(() => parseGradientPaint(value), [value])
    const isGradient = parsedGradient !== null
    const mode: PaintMode = parsedGradient ? parsedGradient.type : 'solid'

    const parsed = React.useMemo(() => parseColor(value, fallbackColor), [value, fallbackColor])
    const currentColorDisplay = React.useMemo(() => formatColor(parsed.hex, parsed.alpha), [parsed.hex, parsed.alpha])

    // Remember recent values per mode while the user toggles tabs inside the popover.
    const lastSolidRef = React.useRef<string>(isGradient ? paintFallbackColor(value, fallbackColor) : value || fallbackColor)
    const lastLinearRef = React.useRef<GradientPaint | null>(parsedGradient?.type === 'linear' ? parsedGradient : null)
    const lastRadialRef = React.useRef<GradientPaint | null>(parsedGradient?.type === 'radial' ? parsedGradient : null)

    const [alphaInputText, setAlphaInputText] = React.useState<string>(() => String(parsed.alpha))
    React.useEffect(() => {
      setAlphaInputText(String(parsed.alpha))
    }, [parsed.alpha])

    const handleAlphaChange = React.useCallback(
      (nextAlpha: number) => {
        const clamped = Math.max(0, Math.min(100, Math.round(nextAlpha)))
        const next = formatColor(parsed.hex, clamped)
        lastSolidRef.current = next
        onValueChange(next)
      },
      [parsed.hex, onValueChange],
    )

    const handleColorChange = React.useCallback(
      (newHex: string) => {
        const next =
          newHex === 'transparent'
            ? '#00000000'
            : formatColor(newHex, parsed.alpha === 0 ? 100 : parsed.alpha)
        lastSolidRef.current = next
        onValueChange(next)
      },
      [parsed.alpha, onValueChange],
    )

    const handleGradientChange = React.useCallback(
      (next: GradientPaint) => {
        if (next.type === 'linear') lastLinearRef.current = next
        else lastRadialRef.current = next
        onValueChange(formatGradientPaint(next))
      },
      [onValueChange],
    )

    const handleModeChange = React.useCallback(
      (nextMode: PaintMode) => {
        if (nextMode === mode) return
        if (parsedGradient) {
          if (parsedGradient.type === 'linear') lastLinearRef.current = parsedGradient
          else lastRadialRef.current = parsedGradient
        } else if (value) {
          lastSolidRef.current = value
        }

        if (nextMode === 'solid') {
          const solid = parsedGradient
            ? paintFallbackColor(value, lastSolidRef.current || fallbackColor)
            : lastSolidRef.current || fallbackColor
          onValueChange(solid)
          return
        }

        const cached = nextMode === 'linear' ? lastLinearRef.current : lastRadialRef.current
        const seeded =
          cached ??
          (parsedGradient
            ? nextMode === 'linear'
              ? { type: 'linear', angle: 180, stops: parsedGradient.stops }
              : { type: 'radial', shape: 'circle', centerX: 50, centerY: 50, stops: parsedGradient.stops }
            : defaultGradientPaint(nextMode, currentColorDisplay))
        handleGradientChange(seeded)
      },
      [mode, parsedGradient, value, fallbackColor, currentColorDisplay, onValueChange, handleGradientChange],
    )

    const triggerLabel =
      pickerAriaLabel ??
      (typeof label === 'string'
        ? `${label} - ${t('common.colorPicker.triggerAria', { defaultValue: 'Bảng màu' })}`
        : t('common.colorPicker.triggerAria', { defaultValue: 'Bảng màu' }))

    const displayText = isGradient
      ? gradientSummaryLabel(value, {
          linear: t('common.colorPicker.linear', { defaultValue: 'Linear' }),
          radial: t('common.colorPicker.radial', { defaultValue: 'Radial' }),
        })
      : value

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
              <span
                className="absolute inset-0 block"
                style={isGradient ? { background: value } : { backgroundColor: currentColorDisplay }}
              />
              {!isGradient && parsed.alpha === 0 && (
                <span className="absolute inset-0 flex items-center justify-center text-2xs font-bold leading-none text-destructive">
                  /
                </span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-68 space-y-3 p-3 text-xs" align="start">
            {allowGradient && <PaintModeTabs mode={mode} onModeChange={handleModeChange} disabled={disabled} />}
            {parsedGradient ? (
              <GradientPaintPanel gradient={parsedGradient} onChange={handleGradientChange} disabled={disabled} />
            ) : (
              <SolidColorPanel
                value={value}
                fallbackColor={fallbackColor}
                onAlphaChange={handleAlphaChange}
                onColorChange={handleColorChange}
                disabled={disabled}
              />
            )}
          </PopoverContent>
        </Popover>

        {/* Ô nhập mã màu (hoặc nhãn gọn read-only khi là gradient) */}
        <Input
          ref={ref}
          id={withChrome ? controlId : id}
          value={displayText}
          readOnly={isGradient}
          onClick={isGradient && !disabled ? () => setPopoverOpen(true) : undefined}
          onChange={(event) => {
            if (!isGradient) {
              lastSolidRef.current = event.target.value
              onValueChange(event.target.value)
            }
          }}
          disabled={disabled}
          required={required}
          aria-invalid={errorId ? true : ariaInvalid}
          aria-describedby={joinIds(ariaDescribedBy, hintId, errorId)}
          placeholder="#000000"
          className={cn('h-8 flex-1 min-w-0 font-mono text-xs', isGradient && 'cursor-pointer', className)}
          {...props}
        />

        {/* Ô chỉnh nhanh độ mờ (%) trên hàng — chỉ hiển thị với màu đặc */}
        {showOpacity && !isGradient && (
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
