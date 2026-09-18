import type { WidgetComponentProps } from '../registry/widget-registry'

export default function ButtonWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const label =
    typeof config.text === 'string' ? config.text : typeof config.label === 'string' ? config.label : 'Nút bấm'
  const variant = config.variant === 'secondary' ? 'secondary' : 'primary'
  return (
    <button
      type="button"
      disabled={config.disabled === true}
      className={`flex h-full w-full items-center justify-center rounded-md px-3 text-center font-semibold ${variant === 'primary' ? 'bg-blue-600 text-white' : 'border border-slate-600 bg-slate-800 text-slate-100'}`}
      style={{ cursor: config.disabled === true ? 'not-allowed' : 'pointer' }}
      aria-label={label}
    >
      {label}
    </button>
  )
}
