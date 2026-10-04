import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'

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
  return (
    <button
      type="button"
      disabled={config.disabled === true}
      className="flex h-full w-full items-center justify-center rounded-md px-3 text-center font-semibold"
      style={{
        cursor: config.disabled === true ? 'not-allowed' : 'pointer',
        background:
          typeof config.background === 'string' ? config.background : variant === 'primary' ? '#2563eb' : '#1e293b',
        color: typeof config.textColor === 'string' ? config.textColor : '#ffffff',
        fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
        borderColor:
          typeof config.borderColor === 'string'
            ? config.borderColor
            : variant === 'secondary'
              ? '#475569'
              : 'transparent',
        borderWidth: 1,
      }}
      aria-label={label}
    >
      {label}
    </button>
  )
}
