import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Search, X } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { paintFallbackColor } from '@/common/utils/color-paint.utils'
import { useWidgetLocalValue } from '@/features/project-code/script-host/screen-local-values'
import { cn } from '@/utils/cn'
import { RUNTIME_FOCUS_CLASS, RUNTIME_HIT_TARGET_CLASS } from '../../constants/runtime-controls.constants'
import { useControlDraft } from '../../hooks/useControlDraft'
import type { WidgetComponentProps } from '../../types'
import { controlName, disabledClass, fieldMaxLength, fieldStyle } from '../../utils/control-widgets.utils'
import {
  SEARCH_DEBOUNCE_MS,
  dateLimit,
  isDateInputType,
  multilineRows,
  nativeDateType,
  withinDateLimits,
  type ExtendedInputType,
} from '../../utils/input-extended.utils'
import { widgetText as text } from '../../utils/widget-values.utils'

const FIELD_CLASS = 'min-h-9 w-full rounded-md border border-hmi-border bg-hmi-surface px-3 text-sm text-hmi-text'

/**
 * INPUT with `inputType` multiline (text area), date / month / time / datetime (native pickers, ISO value)
 * or search (debounced write while typing). Writes and read-only behaviour follow the text input:
 * a bound tag is written through `onValueChange`, an unbound runtime control keeps screen-local state,
 * and the designer canvas stays read-only.
 */
export function ExtendedInput({
  widget,
  value,
  onValueChange,
  writePending,
  runtime,
  kind,
}: WidgetComponentProps & { kind: ExtendedInputType }) {
  const { t } = useTranslation()
  const config = widget.config
  const padding = typeof config.padding === 'number' ? config.padding : undefined
  const { draft, draftRef, setDraft } = useControlDraft<string>()
  const { localValue, setLocalValue, setDraftValue, version } = useWidgetLocalValue(widget, config.value)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const inputRef = useRef<HTMLInputElement>(null)
  const bound = Boolean(onValueChange)
  const editable = bound || (Boolean(runtime) && config.disabled !== true)
  const current = String(value ?? localValue ?? config.value ?? '')
  const name = controlName(widget, t('designer.palette.items.INPUT'))
  const isSearch = kind === 'search'

  const prevVersionRef = useRef(version)
  useEffect(() => {
    if (prevVersionRef.current !== version) {
      prevVersionRef.current = version
      clearTimeout(timer.current)
      setDraft(null)
    }
  }, [version, setDraft])
  useEffect(() => () => clearTimeout(timer.current), [])

  const store = (next: string) => {
    if (onValueChange) void onValueChange(next)
    else setLocalValue(next)
  }
  const discard = () => {
    clearTimeout(timer.current)
    setDraft(null)
    setDraftValue(null)
  }
  const commit = (onlyWhenEdited: boolean) => {
    clearTimeout(timer.current)
    const next = draftRef.current
    setDraft(null)
    setDraftValue(null)
    if (next === null || (onlyWhenEdited && next === current)) return
    store(next)
  }
  const change = (next: string) => {
    setDraft(next)
    setDraftValue(next)
    if (!isSearch) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => commit(true), SEARCH_DEBOUNCE_MS)
  }
  const pick = (next: string) => {
    if (next !== current && withinDateLimits(next, config)) store(next)
  }
  const clearSearch = () => {
    discard()
    if ((draft ?? current) !== '') store('')
    inputRef.current?.focus()
  }

  const shown = editable ? (draft ?? current) : String(value ?? config.value ?? '')
  const maxLength = fieldMaxLength(config)
  const placeholder = isSearch
    ? text(config.placeholder, t('widgets.input.searchPlaceholder'))
    : text(config.placeholder, t('widgets.fallback.enterValue'))
  const style = {
    ...fieldStyle(config),
    paddingLeft: isSearch ? undefined : padding,
    paddingRight: isSearch ? undefined : padding,
  }
  const fieldClass = cn(FIELD_CLASS, editable ? RUNTIME_FOCUS_CLASS : 'outline-hidden')
  const label = config.label ? <span className="truncate">{text(config.label)}</span> : null
  const wrapperClass = cn(
    'flex h-full w-full flex-col justify-center gap-1 text-xs text-hmi-text-secondary',
    editable ? RUNTIME_HIT_TARGET_CLASS : disabledClass(config),
    writePending && 'opacity-70',
  )
  const common = {
    value: shown,
    'aria-label': config.label ? undefined : name,
    'aria-busy': writePending || undefined,
    readOnly: !editable,
    style,
  }

  if (kind === 'multiline') {
    return (
      <label className={wrapperClass}>
        {label}
        <textarea
          {...common}
          rows={multilineRows(config)}
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(event) => change(event.target.value)}
          onKeyDown={(event) => {
            // Enter inserts a newline; Ctrl/Cmd+Enter commits, Esc discards.
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault()
              commit(false)
            } else if (event.key === 'Escape') {
              event.preventDefault()
              discard()
            }
          }}
          onBlur={() => commit(true)}
          className={cn(fieldClass, 'h-full resize-none py-2')}
        />
      </label>
    )
  }

  if (isDateInputType(kind)) {
    return (
      <label className={wrapperClass}>
        {label}
        <input
          {...common}
          type={nativeDateType(kind)}
          min={dateLimit(config, 'min')}
          max={dateLimit(config, 'max')}
          onChange={(event) => pick(event.target.value)}
          className={cn(fieldClass, 'h-full')}
        />
      </label>
    )
  }

  return (
    <label className={wrapperClass}>
      {label}
      <span className="relative flex h-full w-full items-center">
        <Search
          aria-hidden
          className="pointer-events-none absolute left-2.5 size-4 text-hmi-text-muted"
          style={{ color: typeof config.textColor === 'string' ? paintFallbackColor(config.textColor) : undefined }}
        />
        <input
          {...common}
          ref={inputRef}
          type="search"
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(event) => change(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              commit(false)
            } else if (event.key === 'Escape') {
              event.preventDefault()
              clearSearch()
            }
          }}
          onBlur={() => commit(true)}
          className={cn(
            fieldClass,
            'h-full pr-8 pl-8 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden',
          )}
        />
        {editable && shown !== '' && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('widgets.input.clearSearch')}
            onMouseDown={(event) => event.preventDefault()}
            onClick={clearSearch}
            className="absolute right-1.5 size-6 text-hmi-text-muted"
          >
            <X aria-hidden className="size-3.5" />
          </Button>
        )}
      </span>
    </label>
  )
}
