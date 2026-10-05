import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
import type { WidgetComponentProps } from '../types'
import { widgetFontStyle } from '../utils/widget-values.utils'

const ICON_NAMES = new Set<string>(iconNames)

export function ButtonWidget({ widget }: WidgetComponentProps) {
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
  const background =
    disabled && typeof config.disabledBackground === 'string'
      ? config.disabledBackground
      : typeof config.background === 'string'
        ? config.background
        : variant === 'primary'
          ? '#2563eb'
          : '#1e293b'
  const icon = typeof config.icon === 'string' && ICON_NAMES.has(config.icon) ? (config.icon as IconName) : undefined
  const fontSize = typeof config.fontSize === 'number' ? config.fontSize : undefined
  const justify = config.align === 'left' ? 'flex-start' : config.align === 'right' ? 'flex-end' : 'center'
  // Hover / pressed fills go through CSS variables so they work without extra stylesheets.
  const style: CSSProperties & Record<'--btn-hover' | '--btn-pressed', string | undefined> = {
    cursor: disabled ? 'not-allowed' : 'pointer',
    background,
    color: typeof config.textColor === 'string' ? config.textColor : '#ffffff',
    fontSize,
    ...widgetFontStyle(config),
    justifyContent: justify,
    borderColor:
      typeof config.borderColor === 'string' ? config.borderColor : variant === 'secondary' ? '#475569' : 'transparent',
    borderWidth: 1,
    '--btn-hover': !disabled && typeof config.hoverBackground === 'string' ? config.hoverBackground : undefined,
    '--btn-pressed': !disabled && typeof config.pressedBackground === 'string' ? config.pressedBackground : undefined,
  }
  const iconElement = icon ? (
    <DynamicIcon name={icon} size={Math.round((fontSize ?? 14) * 1.15)} aria-hidden="true" />
  ) : null
  return (
    <button
      type="button"
      disabled={disabled}
      className={[
        'flex h-full w-full items-center gap-2 rounded-md px-3 text-center font-semibold transition-colors',
        style['--btn-hover'] ? 'hover:bg-(--btn-hover)!' : '',
        style['--btn-pressed'] ? 'active:bg-(--btn-pressed)!' : '',
      ].join(' ')}
      style={style}
      aria-label={label}
    >
      {config.iconPosition !== 'right' && iconElement}
      {label}
      {config.iconPosition === 'right' && iconElement}
    </button>
  )
}
