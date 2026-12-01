import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { GradientPaintPanel, PaintModeTabs, type PaintMode } from '@/common/components/ui/gradient-paint-panel'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { Separator } from '@/common/components/ui/separator'
import { SolidColorPanel } from '@/common/components/ui/solid-color-panel'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import {
  defaultGradientPaint,
  formatGradientPaint,
  gradientSummaryLabel,
  paintFallbackColor,
  parseGradientPaint,
  type GradientPaint,
} from '@/common/utils/color-paint.utils'
import { cn } from '@/utils/cn'
import { FigmaIconButton } from './FigmaField'

function toHex6(color?: string): string {
  if (!color) return '000000'
  let str = color.trim().replace(/^#/, '')
  if (str.length === 3) {
    str = str
      .split('')
      .map((c) => c + c)
      .join('')
  }
  if (/^[0-9a-fA-F]{6}$/.test(str)) {
    return str.toUpperCase()
  }
  return '000000'
}

export interface FigmaColorPillProps {
  color: string
  opacity?: number
  hidden?: boolean
  ariaLabel?: string
  onChangeColor: (color: string) => void
  onChangeOpacity?: (opacity: number) => void
  onToggleHidden?: () => void
  onRemove?: () => void
  /** Extra control shown at the end, inside the pill (e.g. a reset button). */
  trailing?: React.ReactNode
  /** Allow switching to Linear / Radial gradients in the popover. Defaults to true. */
  allowGradient?: boolean
  className?: string
}

/**
 * Figma-styled color row with clickable swatch popover (Solid / Linear / Radial),
 * uppercase hex code (or compact gradient summary), divider, opacity percentage,
 * and optional eye and minus action buttons.
 */
export function FigmaColorPill({
  color,
  opacity = 1,
  hidden = false,
  ariaLabel,
  onChangeColor,
  onChangeOpacity,
  onToggleHidden,
  onRemove,
  trailing,
  allowGradient = true,
  className,
}: FigmaColorPillProps) {
  const { t } = useTranslation()
  const [popoverOpen, setPopoverOpen] = React.useState(false)

  const parsedGradient = React.useMemo(() => parseGradientPaint(color), [color])
  const isGradient = parsedGradient !== null
  const mode: PaintMode = parsedGradient ? parsedGradient.type : 'solid'

  const hexValue = toHex6(isGradient ? paintFallbackColor(color) : color)
  const [prevColor, setPrevColor] = React.useState(color)
  const [inputText, setInputText] = React.useState<string>(hexValue)
  if (color !== prevColor) {
    setPrevColor(color)
    setInputText(hexValue)
  }

  const opacityPct = Math.round(Math.max(0, Math.min(1, opacity)) * 100)
  const [prevOpacityPct, setPrevOpacityPct] = React.useState(opacityPct)
  const [opacityText, setOpacityText] = React.useState<string>(String(opacityPct))
  if (opacityPct !== prevOpacityPct) {
    setPrevOpacityPct(opacityPct)
    setOpacityText(String(opacityPct))
  }

  const lastSolidRef = React.useRef<string>('#' + hexValue)
  const lastLinearRef = React.useRef<GradientPaint | null>(parsedGradient?.type === 'linear' ? parsedGradient : null)
  const lastRadialRef = React.useRef<GradientPaint | null>(parsedGradient?.type === 'radial' ? parsedGradient : null)

  const handleHexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6)
    setInputText(raw)
    if (raw.length === 6 || raw.length === 3) {
      const next = '#' + raw
      lastSolidRef.current = next
      onChangeColor(next)
    }
  }

  const handleHexBlur = () => {
    const validHex = toHex6(inputText)
    setInputText(validHex)
    const next = '#' + validHex
    lastSolidRef.current = next
    onChangeColor(next)
  }

  const handleOpacityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/[^0-9]/g, '').slice(0, 3)
    setOpacityText(val)
    const num = Number(val)
    if (!Number.isNaN(num) && onChangeOpacity) {
      onChangeOpacity(Math.max(0, Math.min(100, num)) / 100)
    }
  }

  const handleOpacityBlur = () => {
    const num = Number(opacityText)
    const clamped = Number.isNaN(num) ? 100 : Math.max(0, Math.min(100, num))
    setOpacityText(String(clamped))
    onChangeOpacity?.(clamped / 100)
  }

  const handleSolidPanelColor = (nextHex: string) => {
    if (nextHex === 'transparent') {
      if (onChangeOpacity) {
        onChangeOpacity(0)
      } else {
        onChangeColor('transparent')
      }
      return
    }
    lastSolidRef.current = nextHex
    onChangeColor(nextHex)
  }

  const handleGradientChange = (next: GradientPaint) => {
    if (next.type === 'linear') lastLinearRef.current = next
    else lastRadialRef.current = next
    onChangeColor(formatGradientPaint(next))
  }

  const handleModeChange = (nextMode: PaintMode) => {
    if (nextMode === mode) return
    if (parsedGradient) {
      if (parsedGradient.type === 'linear') lastLinearRef.current = parsedGradient
      else lastRadialRef.current = parsedGradient
    } else {
      lastSolidRef.current = '#' + hexValue
    }

    if (nextMode === 'solid') {
      const solid = parsedGradient ? paintFallbackColor(color, lastSolidRef.current) : lastSolidRef.current
      onChangeColor(solid)
      return
    }

    const cached = nextMode === 'linear' ? lastLinearRef.current : lastRadialRef.current
    const seeded =
      cached ??
      (parsedGradient
        ? nextMode === 'linear'
          ? { type: 'linear', angle: 180, stops: parsedGradient.stops }
          : { type: 'radial', shape: 'circle', centerX: 50, centerY: 50, stops: parsedGradient.stops }
        : defaultGradientPaint(nextMode, '#' + hexValue))
    handleGradientChange(seeded)
  }

  const gradientLabel = isGradient
    ? gradientSummaryLabel(color, {
        linear: t('common.colorPicker.linear', { defaultValue: 'Linear' }),
        radial: t('common.colorPicker.radial', { defaultValue: 'Radial' }),
      })
    : ''

  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      {/* Pill Container */}
      <div className="flex min-w-0 flex-1 items-center rounded-lg border border-input/80 bg-field/70 pl-2 pr-2 h-8.5 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field">
        {/* Color Swatch + Popover */}
        <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
          <SimpleTooltip content={ariaLabel}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant={null}
                size={null}
                className="relative size-4.5 shrink-0 cursor-pointer overflow-hidden rounded-md border border-foreground/20 bg-[repeating-conic-gradient(#cbd5e1_0_25%,#fff_0_50%)] bg-[length:8px_8px] shadow-2xs transition-transform hover:scale-105"
                aria-label={ariaLabel ? `${ariaLabel}: ${isGradient ? gradientLabel : '#' + hexValue}` : undefined}
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={
                    isGradient
                      ? { background: color }
                      : { backgroundColor: '#' + hexValue, opacity: onChangeOpacity ? opacityPct / 100 : 1 }
                  }
                />
              </Button>
            </PopoverTrigger>
          </SimpleTooltip>
          <PopoverContent className="w-68 space-y-3 p-3 text-xs" side="left" align="start">
            {allowGradient && <PaintModeTabs mode={mode} onModeChange={handleModeChange} />}
            {parsedGradient ? (
              <GradientPaintPanel gradient={parsedGradient} onChange={handleGradientChange} />
            ) : (
              <SolidColorPanel
                value={'#' + hexValue}
                fallbackColor="#000000"
                alphaOverride={onChangeOpacity ? opacityPct : 100}
                onAlphaChange={onChangeOpacity ? (pct) => onChangeOpacity(pct / 100) : undefined}
                onColorChange={handleSolidPanelColor}
              />
            )}
          </PopoverContent>
        </Popover>

        {/* Hex Text Input (or compact read-only label when gradient) */}
        {isGradient ? (
          <input
            type="text"
            readOnly
            aria-label={ariaLabel}
            value={gradientLabel}
            onClick={() => setPopoverOpen(true)}
            className="ml-2 w-16 min-w-0 flex-1 cursor-pointer truncate bg-transparent font-mono text-xs font-medium text-foreground outline-none"
          />
        ) : (
          <input
            type="text"
            aria-label={ariaLabel}
            value={inputText}
            onChange={handleHexChange}
            onBlur={handleHexBlur}
            placeholder="000000"
            className="ml-2 w-16 min-w-0 flex-1 bg-transparent font-mono text-xs uppercase font-medium text-foreground outline-none placeholder:text-muted-foreground/50"
          />
        )}

        {onChangeOpacity && !isGradient && (
          <>
            <Separator orientation="vertical" className="mx-1 h-3.5 bg-border/60" />
            <div className="ml-auto flex shrink-0 items-center">
              <input
                type="text"
                value={opacityText}
                onChange={handleOpacityChange}
                onBlur={handleOpacityBlur}
                className="w-7 text-right bg-transparent font-mono text-xs text-foreground outline-none disabled:opacity-50"
              />
              <span className="ml-0.5 select-none font-mono text-3xs text-muted-foreground">%</span>
            </div>
          </>
        )}
        {trailing}
      </div>

      {/* Visibility Toggle Button */}
      {onToggleHidden && (
        <FigmaIconButton
          title={hidden ? t('designer.inspector.fields.showPaint') : t('designer.inspector.fields.hidePaint')}
          onClick={onToggleHidden}
          className="h-7.5 w-7"
        >
          {hidden ? (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-muted-foreground/50"
            >
              <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
              <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
              <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
              <line x1="2" x2="22" y1="2" y2="22" />
            </svg>
          ) : (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          )}
        </FigmaIconButton>
      )}

      {/* Remove Button */}
      {onRemove && (
        <FigmaIconButton title={t('designer.inspector.fields.removePaint')} onClick={onRemove} className="h-7.5 w-7">
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="5" x2="19" y1="12" y2="12" />
          </svg>
        </FigmaIconButton>
      )}
    </div>
  )
}
