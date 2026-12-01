import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
import { Button } from '@/common/components/ui/button'
import { isGradientPaint, paintFallbackColor, paintToCss } from '@/common/utils/color-paint.utils'
import { cn } from '@/utils/cn'
import { RUNTIME_FOCUS_CLASS, RUNTIME_HIT_TARGET_CLASS } from '../constants/runtime-controls.constants'
import { clickNavigateTarget, useNavigationActive, useWidgetBadgeText } from '../hooks/useNavigationHighlight'
import type { WidgetComponentProps } from '../types'
import { widgetFontStyle } from '../utils/widget-values.utils'

/** Text drawn on top of the accent colour (primary / highlighted buttons). */
const ON_ACCENT_TEXT = '#ffffff'

const ICON_NAMES = new Set<string>(iconNames)

export function ButtonWidget({ widget, onValueChange, writePending, values, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const label =
    typeof config.text === 'string'
      ? config.text
      : typeof config.label === 'string'
        ? config.label
        : t('designer.palette.items.BUTTON')
  const variant = config.variant === 'secondary' ? 'secondary' : 'primary'
  const disabled = config.disabled === true
  // Optional: light up while the CLICK action's target screen is shown / last picked in the group.
  const highlightActive = config.highlightActive === true
  const { isActive: active, select } = useNavigationActive(
    { widget, runtime },
    highlightActive ? clickNavigateTarget(widget) : undefined,
    true,
    false,
  )
  const highlighted = highlightActive && active
  const badgeText = useWidgetBadgeText({ widget, values, runtime })
  const background = highlighted
    ? typeof config.activeBackground === 'string'
      ? config.activeBackground
      : 'var(--hmi-accent)'
    : disabled && typeof config.disabledBackground === 'string'
      ? config.disabledBackground
      : typeof config.background === 'string'
        ? config.background
        : variant === 'primary'
          ? 'var(--hmi-accent)'
          : 'var(--hmi-surface-muted)'
  const icon = typeof config.icon === 'string' && ICON_NAMES.has(config.icon) ? (config.icon as IconName) : undefined
  const fontSize = typeof config.fontSize === 'number' ? config.fontSize : undefined
  const justify = config.align === 'left' ? 'flex-start' : config.align === 'right' ? 'flex-end' : 'center'

  const isMomentary = config.behavior === 'momentary' && Boolean(onValueChange)
  const pressValue = config.pressValue !== undefined ? config.pressValue : true
  const releaseValue = config.releaseValue !== undefined ? config.releaseValue : false

  const [pressed, setPressed] = useState(false)
  const pressedRef = useRef(false)

  useEffect(() => {
    pressedRef.current = pressed
  }, [pressed])

  // Release on unmount if pressed
  useEffect(() => {
    return () => {
      if (pressedRef.current && isMomentary && onValueChange) {
        void onValueChange(releaseValue)
      }
    }
  }, [isMomentary, onValueChange, releaseValue])

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (!isMomentary || disabled || event.button !== 0) return
    setPressed(true)
    void onValueChange?.(pressValue)
  }

  const handlePointerUp = () => {
    if (!isMomentary || !pressedRef.current) return
    setPressed(false)
    void onValueChange?.(releaseValue)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!isMomentary || disabled || (event.key !== ' ' && event.key !== 'Enter')) return
    if (!pressedRef.current) {
      setPressed(true)
      void onValueChange?.(pressValue)
    }
  }

  const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!isMomentary || (event.key !== ' ' && event.key !== 'Enter')) return
    if (pressedRef.current) {
      setPressed(false)
      void onValueChange?.(releaseValue)
    }
  }

  const textColor = highlighted
    ? typeof config.activeTextColor === 'string'
      ? config.activeTextColor
      : ON_ACCENT_TEXT
    : typeof config.textColor === 'string'
      ? config.textColor
      : variant === 'primary'
        ? ON_ACCENT_TEXT
        : 'var(--hmi-text)'
  const isGradientText = isGradientPaint(textColor)
  const rawBorderColor =
    typeof config.borderColor === 'string'
      ? config.borderColor
      : variant === 'secondary'
        ? 'var(--hmi-border)'
        : 'transparent'
  const borderPaint = isGradientPaint(rawBorderColor)
    ? paintToCss(rawBorderColor, 'border', { radius: 6, innerBackground: background })
    : { borderColor: rawBorderColor }

  // Hover / pressed fills go through CSS variables so they work without extra stylesheets.
  const style: CSSProperties & Record<'--btn-hover' | '--btn-pressed', string | undefined> = {
    cursor: disabled ? 'not-allowed' : 'pointer',
    background,
    color: isGradientText ? paintFallbackColor(textColor) : textColor,
    fontSize,
    ...widgetFontStyle(config),
    justifyContent: justify,
    ...borderPaint,
    borderWidth: 1,
    '--btn-hover': !disabled && typeof config.hoverBackground === 'string' ? config.hoverBackground : undefined,
    '--btn-pressed': !disabled && typeof config.pressedBackground === 'string' ? config.pressedBackground : undefined,
  }
  const iconElement = icon ? (
    <DynamicIcon name={icon} size={Math.round((fontSize ?? 14) * 1.15)} aria-hidden="true" />
  ) : null

  return (
    <Button
      type="button"
      variant="ghost"
      disabled={disabled}
      aria-pressed={isMomentary ? pressed : undefined}
      aria-busy={writePending || undefined}
      className={cn(
        // Reset the primitive's app sizing/feedback: the widget draws its own HMI look from config.
        'flex h-full w-full items-center gap-2 whitespace-normal rounded-md px-3 py-0 text-center text-[1em] font-semibold transition-colors active:scale-100 disabled:pointer-events-auto disabled:opacity-100',
        onValueChange && RUNTIME_HIT_TARGET_CLASS,
        onValueChange && RUNTIME_FOCUS_CLASS,
        writePending && 'opacity-70',
        style['--btn-hover'] && 'hover:[background:var(--btn-hover)]!',
        (pressed || style['--btn-pressed']) &&
          (pressed ? '[background:var(--btn-pressed)]!' : 'active:[background:var(--btn-pressed)]!'),
      )}
      style={style}
      aria-label={label}
      aria-current={highlighted ? 'page' : undefined}
      onClick={() => {
        if (highlightActive && clickNavigateTarget(widget)) select()
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onBlur={handlePointerUp}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
    >
      {config.iconPosition !== 'right' && iconElement}
      {isGradientText ? <span style={paintToCss(textColor, 'text')}>{label}</span> : label}
      {config.iconPosition === 'right' && iconElement}
      {badgeText && (
        <span
          className="flex h-5 min-w-5 items-center justify-center rounded-full bg-hmi-bad px-1.5 text-2xs font-bold text-hmi-surface shadow-xs"
          aria-label={t('widgets.navigation.badge', '{{badge}} cảnh báo', { badge: badgeText })}
        >
          {badgeText}
        </span>
      )}
    </Button>
  )
}
