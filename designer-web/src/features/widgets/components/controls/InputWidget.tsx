import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useWidgetLocalValue } from '@/features/project-code/script-host/screen-local-values'
import { cn } from '@/utils/cn'
import { RUNTIME_FOCUS_CLASS, RUNTIME_HIT_TARGET_CLASS } from '../../constants/runtime-controls.constants'
import { useControlDraft } from '../../hooks/useControlDraft'
import type { WidgetComponentProps } from '../../types'
import { controlName, disabledClass, fieldMaxLength, fieldStyle } from '../../utils/control-widgets.utils'
import { widgetText as text } from '../../utils/widget-values.utils'
import { extendedInputType } from '../../utils/input-extended.utils'
import { ExtendedInput } from './ExtendedInput'
import { NumericInput } from './NumericInput'

/**
 * One input control: `inputType: 'number'` is the numeric entry (limits, keypad); multiline, date, month,
 * time, datetime and search are the extended input; anything else is free text.
 */
export function InputWidget(props: WidgetComponentProps) {
  const kind = extendedInputType(props.widget.config)
  if (kind) return <ExtendedInput {...props} kind={kind} />
  return props.widget.config.inputType === 'number' ? <NumericInput {...props} /> : <TextInput {...props} />
}

function TextInput({ widget, value, onValueChange, writePending, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const padding = typeof config.padding === 'number' ? config.padding : undefined
  const { draft, draftRef, setDraft } = useControlDraft<string>()
  const isRuntime = Boolean(runtime)
  const { localValue, setLocalValue, setDraftValue, version } = useWidgetLocalValue(widget, config.value)

  const prevVersionRef = useRef(version)
  useEffect(() => {
    if (prevVersionRef.current !== version) {
      prevVersionRef.current = version
      setDraft(null)
    }
  }, [version, setDraft])

  const current = String(value ?? localValue ?? config.value ?? '')

  if (onValueChange) {
    const commit = (onlyWhenEdited: boolean) => {
      const next = draftRef.current
      setDraft(null)
      setDraftValue(null)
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
          type={config.inputType === 'password' ? 'password' : 'text'}
          value={draft ?? current}
          aria-label={config.label ? undefined : controlName(widget, t('designer.palette.items.INPUT'))}
          aria-busy={writePending || undefined}
          maxLength={fieldMaxLength(config)}
          placeholder={text(config.placeholder, t('widgets.fallback.enterValue'))}
          onChange={(event) => {
            setDraft(event.target.value)
            setDraftValue(event.target.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              commit(false)
            } else if (event.key === 'Escape') {
              event.preventDefault()
              setDraft(null)
              setDraftValue(null)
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

  // No binding: in runtime and preview, keep value in screen-local state
  if (isRuntime && config.disabled !== true) {
    const commitLocal = (onlyWhenEdited: boolean) => {
      const next = draftRef.current
      setDraft(null)
      setDraftValue(null)
      if (next === null || (onlyWhenEdited && next === current)) return
      setLocalValue(next)
    }
    return (
      <label
        className={cn(
          'flex h-full w-full flex-col justify-center gap-1 text-xs text-hmi-text-secondary ',
          RUNTIME_HIT_TARGET_CLASS,
        )}
      >
        {config.label ? <span className="truncate">{text(config.label)}</span> : null}
        <input
          type={config.inputType === 'password' ? 'password' : 'text'}
          value={draft ?? current}
          aria-label={config.label ? undefined : controlName(widget, t('designer.palette.items.INPUT'))}
          maxLength={fieldMaxLength(config)}
          placeholder={text(config.placeholder, t('widgets.fallback.enterValue'))}
          onChange={(event) => {
            setDraft(event.target.value)
            setDraftValue(event.target.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              commitLocal(false)
            } else if (event.key === 'Escape') {
              event.preventDefault()
              setDraft(null)
              setDraftValue(null)
            }
          }}
          onBlur={() => commitLocal(true)}
          className={cn(
            'h-full min-h-9 w-full rounded-md border border-hmi-border bg-hmi-surface px-3 text-sm text-hmi-text ',
            RUNTIME_FOCUS_CLASS,
          )}
          style={{ ...fieldStyle(config), paddingLeft: padding, paddingRight: padding }}
        />
      </label>
    )
  }

  // Designer canvas: remains readOnly
  return (
    <label
      className={`flex h-full w-full flex-col justify-center gap-1 text-xs text-hmi-text-secondary${disabledClass(config)}`}
    >
      {config.label ? <span className="truncate">{text(config.label)}</span> : null}
      <input
        type={config.inputType === 'password' ? 'password' : 'text'}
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
