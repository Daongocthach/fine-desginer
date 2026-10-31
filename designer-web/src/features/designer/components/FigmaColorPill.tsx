import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Separator } from '@/common/components/ui/separator'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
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
  className?: string
}

/**
 * Figma-styled color row with clickable swatch, uppercase hex code, divider,
 * opacity percentage, and optional eye and minus action buttons.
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
  className,
}: FigmaColorPillProps) {
  const { t } = useTranslation()
  const colorInputRef = React.useRef<HTMLInputElement>(null)
  const hexValue = toHex6(color)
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

  const handleHexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6)
    setInputText(raw)
    if (raw.length === 6 || raw.length === 3) {
      onChangeColor('#' + raw)
    }
  }

  const handleHexBlur = () => {
    const validHex = toHex6(inputText)
    setInputText(validHex)
    onChangeColor('#' + validHex)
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

  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      {/* Pill Container */}
      <div className="flex min-w-0 flex-1 items-center rounded-lg border border-input/80 bg-field/70 pl-2 pr-2 h-8.5 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field">
        {/* Color Swatch */}
        <SimpleTooltip content={ariaLabel}>
          <Button
            type="button"
            variant={null}
            size={null}
            onClick={() => colorInputRef.current?.click()}
            className="relative size-4.5 shrink-0 cursor-pointer overflow-hidden rounded-md border border-foreground/20 bg-[repeating-conic-gradient(#cbd5e1_0_25%,#fff_0_50%)] bg-[length:8px_8px] shadow-2xs transition-transform hover:scale-105"
            aria-label={ariaLabel ? `${ariaLabel}: #${hexValue}` : undefined}
          >
            {/* Colour over a checkerboard, so a transparent or translucent colour reads as such. */}
            <span
              aria-hidden="true"
              className="absolute inset-0"
              style={{ backgroundColor: '#' + hexValue, opacity: onChangeOpacity ? opacityPct / 100 : 1 }}
            />
            <input
              ref={colorInputRef}
              type="color"
              value={'#' + hexValue}
              onChange={(e) => onChangeColor(e.target.value)}
              className="absolute inset-0 opacity-0 cursor-pointer pointer-events-none"
              tabIndex={-1}
            />
          </Button>
        </SimpleTooltip>

        {/* Hex Text Input */}
        <input
          type="text"
          aria-label={ariaLabel}
          value={inputText}
          onChange={handleHexChange}
          onBlur={handleHexBlur}
          placeholder="000000"
          className="ml-2 w-16 min-w-0 flex-1 bg-transparent font-mono text-xs uppercase font-medium text-foreground outline-none placeholder:text-muted-foreground/50"
        />

        {onChangeOpacity && (
          <>
            {/* Vertical Divider */}
            <Separator orientation="vertical" className="mx-1 h-3.5 bg-border/60" />

            {/* Opacity % */}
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
