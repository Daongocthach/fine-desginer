import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'
import { RUNTIME_FOCUS_CLASS, RUNTIME_HIT_TARGET_CLASS } from '../../constants/runtime-controls.constants'
import { SECRET_AUTH_FIELDS, type AuthField } from '../../constants/runtime-auth.constants'
import { useControlDraft } from '../../hooks/useControlDraft'
import { useRuntimeAuth } from '../../hooks/useRuntimeAuth'
import type { WidgetComponentProps } from '../../types'
import {
  authFieldAutoComplete,
  controlName,
  disabledClass,
  fieldMaxLength,
  fieldStyle,
  isAuthField,
} from '../../utils/control-widgets.utils'
import { widgetText as text } from '../../utils/widget-values.utils'
import { NumericInput } from './NumericInput'

/** One input control: `inputType: 'number'` is the numeric entry (limits, keypad), anything else free text. */
export function InputWidget(props: WidgetComponentProps) {
  if (isAuthField(props.widget.config.authField))
    return <AuthFieldInput {...props} field={props.widget.config.authField} />
  return props.widget.config.inputType === 'number' ? <NumericInput {...props} /> : <TextInput {...props} />
}

/**
 * Field of the project's sign-in or registration form (`config.authField`):
 * not bound to a tag, its text goes to the runtime account actions of the
 * screen. Password fields are masked; the design canvas shows the empty field.
 */
function AuthFieldInput({ widget, field }: WidgetComponentProps & { field: AuthField }) {
  const { t } = useTranslation()
  const auth = useRuntimeAuth()
  const config = widget.config
  const padding = typeof config.padding === 'number' ? config.padding : undefined
  const secret = SECRET_AUTH_FIELDS.includes(field)
  return (
    <label
      className={cn(
        'flex h-full w-full flex-col justify-center gap-1 text-xs text-hmi-text-secondary',
        auth && RUNTIME_HIT_TARGET_CLASS,
      )}
    >
      {config.label ? <span className="truncate">{text(config.label)}</span> : null}
      <input
        type={secret ? 'password' : 'text'}
        readOnly={!auth}
        value={auth?.fields[field] ?? ''}
        autoComplete={authFieldAutoComplete(field, secret)}
        aria-label={config.label ? undefined : controlName(widget, t(`widgets.authFields.${field}`))}
        maxLength={fieldMaxLength(config)}
        placeholder={text(config.placeholder, t(`widgets.authFields.${field}`))}
        onChange={(event) => auth?.setField(field, event.target.value)}
        className={cn(
          'h-full min-h-9 w-full rounded-md border border-hmi-border bg-hmi-surface px-3 text-sm text-hmi-text',
          auth ? RUNTIME_FOCUS_CLASS : 'outline-hidden',
        )}
        style={{ ...fieldStyle(config), paddingLeft: padding, paddingRight: padding }}
      />
    </label>
  )
}

function TextInput({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const padding = typeof config.padding === 'number' ? config.padding : undefined
  const { draft, draftRef, setDraft } = useControlDraft<string>()
  const current = String(value ?? config.value ?? '')
  if (onValueChange) {
    const commit = (onlyWhenEdited: boolean) => {
      const next = draftRef.current
      setDraft(null)
      if (next === null || (onlyWhenEdited && next === current)) return
      void onValueChange(next)
    }
    return (
      // The label carries the hit target: inputs have no ::after, and a click on the label focuses the input.
      <label
        className={cn(
          'flex h-full w-full flex-col justify-center gap-1 text-xs text-hmi-text-secondary ',
          RUNTIME_HIT_TARGET_CLASS,
          writePending && 'opacity-70',
        )}
      >
        {config.label ? <span className="truncate">{text(config.label)}</span> : null}
        <input
          value={draft ?? current}
          aria-label={config.label ? undefined : controlName(widget, t('designer.palette.items.INPUT'))}
          aria-busy={writePending || undefined}
          maxLength={fieldMaxLength(config)}
          placeholder={text(config.placeholder, t('widgets.fallback.enterValue'))}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              commit(false)
            } else if (event.key === 'Escape') {
              event.preventDefault()
              setDraft(null)
            }
          }}
          onBlur={() => commit(true)}
          className={cn(
            'h-full min-h-9 w-full rounded-md border border-hmi-border bg-hmi-surface px-3 text-sm text-hmi-text ',
            RUNTIME_FOCUS_CLASS,
          )}
          style={{ ...fieldStyle(config), paddingLeft: padding, paddingRight: padding }}
        />
      </label>
    )
  }
  return (
    <label
      className={`flex h-full w-full flex-col justify-center gap-1 text-xs text-hmi-text-secondary${disabledClass(config)}`}
    >
      {config.label ? <span className="truncate">{text(config.label)}</span> : null}
      <input
        readOnly
        value={String(value ?? config.value ?? '')}
        maxLength={fieldMaxLength(config)}
        placeholder={text(config.placeholder, t('widgets.fallback.enterValue'))}
        className="h-full min-h-9 w-full rounded-md border border-hmi-border bg-hmi-surface px-3 text-sm text-hmi-text outline-hidden"
        style={{ ...fieldStyle(config), paddingLeft: padding, paddingRight: padding }}
      />
    </label>
  )
}
