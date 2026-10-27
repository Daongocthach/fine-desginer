import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { NumericKeypad } from './NumericKeypad'
import { usesKeypad } from '../utils/keypad.utils'
import { useNavigationSelection } from '../hooks/useNavigationSelection'
import {
  findClickScreenAction,
  getWidgetActionName,
  WIDGET_ACTION_NAVIGATE_SCREEN,
} from '../utils/widget-actions.utils'
import { HMI_COLORS } from '../constants/hmi-colors.constants'
import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight, ExternalLink, Minus, Plus } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { cn } from '@/utils/cn'
import { RUNTIME_FOCUS_CLASS, RUNTIME_HIT_TARGET_CLASS } from '../constants/runtime-controls.constants'
import { AUTH_FIELDS, SECRET_AUTH_FIELDS, type AuthField } from '../constants/runtime-auth.constants'
import { useRuntimeAuth } from '../hooks/useRuntimeAuth'
import type { DesignerWidget, WidgetComponentProps } from '../types'
import { clampWriteValue, isWithinWriteLimits } from '../utils/binding-write.utils'
import {
  basicFontStyle,
  formatWidgetNumber,
  isActiveState,
  widgetNumber as number,
  widgetText as text,
} from '../utils/widget-values.utils'

function optionList(value: unknown): Array<{ label: string; value: string }> {
  if (!Array.isArray(value)) return []
  return value.flatMap((option) => {
    if (typeof option === 'string' || typeof option === 'number') {
      const normalized = String(option)
      return [{ label: normalized, value: normalized }]
    }
    if (!option || typeof option !== 'object') return []
    const record = option as Record<string, unknown>
    const normalizedValue = String(record.value ?? record.label ?? '')
    return normalizedValue ? [{ label: text(record.label, normalizedValue), value: normalizedValue }] : []
  })
}

/** Faded look of a disabled control (static or bound `disabled`). */
function disabledClass(config: Record<string, unknown>): string {
  return config.disabled === true ? ' opacity-60' : ''
}

/** Field styling shared by the input-like widgets (only keys that are set override the theme). */
function fieldStyle(config: Record<string, unknown>): CSSProperties {
  return {
    color: typeof config.textColor === 'string' ? config.textColor : undefined,
    ...basicFontStyle(config),
    background: typeof config.background === 'string' ? config.background : undefined,
    borderColor: typeof config.borderColor === 'string' ? config.borderColor : undefined,
    borderRadius: typeof config.radius === 'number' ? config.radius : undefined,
  }
}

/** Accessible name of a runtime control: its label, else the widget name, else `fallback`. */
function controlName(widget: DesignerWidget, fallback: string): string {
  return text(widget.config.label) || widget.name || fallback
}

/** Hit target, focus ring and pending look of a runtime control (E10). */
function runtimeControlClass(writePending?: boolean): string {
  return cn(RUNTIME_HIT_TARGET_CLASS, RUNTIME_FOCUS_CLASS, 'cursor-pointer', writePending && 'opacity-70')
}

/** `base` plus the runtime control classes when the control is interactive; `base` untouched otherwise. */
function withRuntimeControl(base: string, interactive: boolean, writePending?: boolean): string {
  return interactive ? cn(base, runtimeControlClass(writePending)) : base
}

/** Click, Space and Enter run `onPress`, for an element with a widget role (not a native button). */
function pressHandlers(onPress: () => void) {
  return {
    tabIndex: 0,
    onClick: onPress,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      onPress()
    },
  }
}

function finiteOrUndefined(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/** Draft text of an input being edited; the ref mirrors it for handlers running before a re-render. */
function useDraft() {
  const [draft, setDraftState] = useState<string | null>(null)
  const ref = useRef<string | null>(null)
  const setDraft = (next: string | null) => {
    ref.current = next
    setDraftState(next)
  }
  return { draft, draftRef: ref, setDraft }
}

/** One input control: `inputType: 'number'` is the numeric entry (limits, keypad), anything else free text. */
/** Value of an operator input: the widget's decimals when set, else the number as typed (no default rounding). */
function inputNumber(value: number, decimals: unknown) {
  return typeof decimals === 'number' ? formatWidgetNumber(value, decimals) : String(value)
}

export function InputWidget(props: WidgetComponentProps) {
  if (isAuthField(props.widget.config.authField))
    return <AuthFieldInput {...props} field={props.widget.config.authField} />
  return props.widget.config.inputType === 'number' ? <NumericInput {...props} /> : <TextInput {...props} />
}

function isAuthField(value: unknown): value is AuthField {
  return (AUTH_FIELDS as readonly unknown[]).includes(value)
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
        autoComplete={
          field === 'employeeCode'
            ? 'username'
            : field === 'password'
              ? 'current-password'
              : secret
                ? 'new-password'
                : 'off'
        }
        aria-label={config.label ? undefined : controlName(widget, t(`widgets.authFields.${field}`))}
        maxLength={typeof config.maxLength === 'number' && config.maxLength > 0 ? config.maxLength : undefined}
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
  const { draft, draftRef, setDraft } = useDraft()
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
          maxLength={typeof config.maxLength === 'number' && config.maxLength > 0 ? config.maxLength : undefined}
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
        maxLength={typeof config.maxLength === 'number' && config.maxLength > 0 ? config.maxLength : undefined}
        placeholder={text(config.placeholder, t('widgets.fallback.enterValue'))}
        className="h-full min-h-9 w-full rounded-md border border-hmi-border bg-hmi-surface px-3 text-sm text-hmi-text outline-hidden"
        style={{ ...fieldStyle(config), paddingLeft: padding, paddingRight: padding }}
      />
    </label>
  )
}

export function SelectWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const options = optionList(config.options)
  const selected = String(value ?? config.value ?? options[0]?.value ?? '')
  const selectedLabel = options.find((option) => option.value === selected)?.label ?? selected
  if (onValueChange) {
    // Radix forbids '' as an item value; '' as the select value shows the placeholder.
    const items = options.filter((option) => option.value !== '')
    return (
      <Select
        value={items.some((option) => option.value === selected) ? selected : ''}
        onValueChange={(next) => void onValueChange(next)}
      >
        <SelectTrigger
          aria-label={controlName(widget, t('designer.palette.items.SELECT'))}
          aria-busy={writePending || undefined}
          className={cn('h-full w-full', runtimeControlClass(writePending))}
          style={fieldStyle(config)}
        >
          <SelectValue placeholder={text(config.placeholder, t('widgets.fallback.select'))} />
        </SelectTrigger>
        <SelectContent>
          {items.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }
  return (
    <div
      className={`flex h-full w-full items-center justify-between rounded-md border border-hmi-border bg-hmi-surface px-3 text-sm text-hmi-text${disabledClass(config)}`}
      style={fieldStyle(config)}
    >
      <span className="truncate">{selectedLabel || text(config.placeholder, t('widgets.fallback.select'))}</span>
      <ChevronDown size={16} className="shrink-0 text-hmi-text-muted" />
    </div>
  )
}

function RadioDot({
  checked,
  size,
  active,
  inactive,
  dotColor,
}: {
  checked: boolean
  size?: number | string
  active: string
  inactive: string
  dotColor?: string
}) {
  if (size !== undefined) {
    const numSize = typeof size === 'number' ? size : 20
    return (
      <svg
        viewBox="0 0 100 100"
        className="shrink-0 select-none pointer-events-none"
        style={{ width: numSize, height: numSize }}
        aria-hidden="true"
      >
        <circle
          cx="50"
          cy="50"
          r="44"
          className="fill-hmi-surface "
          stroke={checked ? active : inactive}
          strokeWidth="8"
        />
        {checked ? <circle cx="50" cy="50" r="24" fill={dotColor || active} /> : null}
      </svg>
    )
  }

  return (
    <svg
      viewBox="0 0 100 100"
      className="aspect-square max-h-full max-w-full w-full h-auto shrink-0 select-none pointer-events-none"
      style={{ width: '100%', height: 'auto', maxWidth: '100%', maxHeight: '100%' }}
      aria-hidden="true"
    >
      <circle
        cx="50"
        cy="50"
        r="44"
        className="fill-hmi-surface "
        stroke={checked ? active : inactive}
        strokeWidth="8"
      />
      {checked ? <circle cx="50" cy="50" r="24" fill={dotColor || active} /> : null}
    </svg>
  )
}

export function RadioWidget(props: WidgetComponentProps) {
  const { widget, value, onValueChange, writePending } = props
  const { t } = useTranslation()
  const config = widget.config
  // A radio with options is a radio group (label + value per option).
  if (optionList(config.options).length > 0) return <RadioGroupWidget {...props} />
  const checked = isActiveState(value ?? config.value ?? config.state)
  const active = text(config.activeColor ?? config.checkedColor, HMI_COLORS.accent)
  const inactive = text(config.inactiveColor ?? config.uncheckedColor, HMI_COLORS.neutral)
  const dotColor = text(config.checkColor ?? config.dotColor, active)
  const hasLabel = Boolean(typeof config.label === 'string' ? config.label.trim() : config.label)
  // A single radio can only be selected, not cleared, by the user.
  const interactive = onValueChange
    ? {
        role: 'radio',
        'aria-checked': checked,
        'aria-label': controlName(widget, t('designer.palette.items.RADIO')),
        'aria-busy': writePending || undefined,
        ...pressHandlers(() => {
          if (!checked) void onValueChange(true)
        }),
      }
    : {}

  return (
    <div
      className={withRuntimeControl(
        `flex h-full w-full items-center justify-start ${hasLabel ? 'gap-2 px-2' : 'px-2'} text-sm text-hmi-text-secondary `,
        Boolean(onValueChange),
        writePending,
      )}
      style={{ color: typeof config.labelColor === 'string' ? config.labelColor : undefined }}
      {...interactive}
    >
      <div
        className="flex items-center justify-center shrink-0 aspect-square max-h-full h-full w-auto"
        style={{ height: '100%', width: 'auto', maxHeight: '100%', maxWidth: '100%' }}
      >
        <RadioDot checked={checked} active={active} inactive={inactive} dotColor={dotColor} />
      </div>
      {hasLabel ? <span className="truncate">{text(config.label)}</span> : null}
    </div>
  )
}

function RadioGroupWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const options = optionList(config.options)
  const selected = String(value ?? config.value ?? options[0]?.value ?? '')
  const vertical = config.orientation === 'vertical'
  const gap = number(config.gap, 16)
  const size = Math.max(10, number(config.boxSize ?? config.size, 16))
  const active = text(config.activeColor ?? config.checkedColor, HMI_COLORS.accent)
  const inactive = text(config.inactiveColor ?? config.uncheckedColor, HMI_COLORS.neutral)
  const dotColor = text(config.checkColor ?? config.dotColor, active)
  const optionRefs = useRef<Array<HTMLSpanElement | null>>([])

  if (onValueChange) {
    const selectedIndex = options.findIndex((option) => option.value === selected)
    const choose = (index: number) => {
      const option = options[index]
      if (!option) return
      optionRefs.current[index]?.focus()
      if (option.value !== selected) void onValueChange(option.value)
    }
    // Arrow keys move the selection (and write it), like a native radio group.
    const onKeyDown = (event: KeyboardEvent<HTMLElement>, index: number) => {
      const step =
        event.key === 'ArrowDown' || event.key === 'ArrowRight'
          ? 1
          : event.key === 'ArrowUp' || event.key === 'ArrowLeft'
            ? -1
            : 0
      if (step !== 0) {
        event.preventDefault()
        choose((index + step + options.length) % options.length)
      } else if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault()
        choose(index)
      }
    }
    const groupName = controlName(widget, t('designer.palette.items.RADIO'))
    return (
      <div
        role="radiogroup"
        aria-label={groupName}
        aria-busy={writePending || undefined}
        aria-orientation={vertical ? 'vertical' : 'horizontal'}
        className={cn('flex h-full w-full flex-col justify-center', writePending && 'opacity-70')}
      >
        {config.label ? (
          <span className="mb-1 text-xs font-medium text-hmi-text-muted ">{text(config.label)}</span>
        ) : null}
        <div
          className={`flex h-full w-full text-sm text-hmi-text-secondary ${
            vertical ? 'flex-col justify-center' : 'flex-wrap items-center'
          }`}
          style={{
            gap: vertical ? gap / 2 : `${gap / 2}px ${gap}px`,
            color: typeof config.labelColor === 'string' ? config.labelColor : undefined,
          }}
        >
          {options.map((option, index) => {
            const checked = selected === option.value
            // Roving focus: only the selected option (else the first) is in the tab order.
            const focusable = selectedIndex === -1 ? index === 0 : checked
            return (
              <span
                key={option.value}
                ref={(element) => {
                  optionRefs.current[index] = element
                }}
                role="radio"
                aria-checked={checked}
                tabIndex={focusable ? 0 : -1}
                onClick={() => choose(index)}
                onKeyDown={(event) => onKeyDown(event, index)}
                className={cn('flex items-center gap-1.5 rounded-sm', runtimeControlClass())}
              >
                <RadioDot checked={checked} size={size} active={active} inactive={inactive} dotColor={dotColor} />
                {option.label}
              </span>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className={`flex h-full w-full flex-col justify-center${disabledClass(config)}`}>
      {config.label ? (
        <span className="mb-1 text-xs font-medium text-hmi-text-muted ">{text(config.label)}</span>
      ) : null}
      <div
        className={`flex h-full w-full text-sm text-hmi-text-secondary ${
          vertical ? 'flex-col justify-center' : 'flex-wrap items-center'
        }`}
        style={{
          gap: vertical ? gap / 2 : `${gap / 2}px ${gap}px`,
          color: typeof config.labelColor === 'string' ? config.labelColor : undefined,
        }}
      >
        {options.map((option) => (
          <span key={option.value} className="flex items-center gap-1.5">
            <RadioDot
              checked={selected === option.value}
              size={size}
              active={active}
              inactive={inactive}
              dotColor={dotColor}
            />
            {option.label}
          </span>
        ))}
      </div>
    </div>
  )
}

function CheckboxGroupWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const options = optionList(config.options)
  const selectedValues = Array.isArray(value)
    ? value.map(String)
    : Array.isArray(config.value)
      ? config.value.map(String)
      : typeof value === 'string' && value.includes(',')
        ? value.split(',').map((s) => s.trim())
        : [String(value ?? config.value ?? options[0]?.value ?? '')]
  const vertical = config.orientation === 'vertical'
  const gap = number(config.gap, 16)
  const size = Math.max(10, number(config.boxSize ?? config.size, 16))
  const checkedColor = text(config.checkedColor ?? config.activeColor, HMI_COLORS.accent)
  const uncheckedColor = text(config.uncheckedColor ?? config.inactiveColor, HMI_COLORS.neutral)
  const checkColor = text(config.checkColor ?? config.dotColor, '#ffffff')

  return (
    <div className={`flex h-full w-full flex-col justify-center${disabledClass(config)}`}>
      {config.label ? (
        <span className="mb-1 text-xs font-medium text-hmi-text-muted ">{text(config.label)}</span>
      ) : null}
      <div
        className={`flex h-full w-full text-sm text-hmi-text-secondary ${
          vertical ? 'flex-col justify-center' : 'flex-wrap items-center'
        }`}
        style={{
          gap: vertical ? gap / 2 : `${gap / 2}px ${gap}px`,
          color: typeof config.labelColor === 'string' ? config.labelColor : undefined,
        }}
      >
        {options.map((option) => {
          const checked = selectedValues.includes(option.value)
          return (
            <span key={option.value} className="flex items-center gap-1.5">
              <span
                className="grid shrink-0 place-items-center rounded border bg-hmi-surface "
                style={{
                  width: size,
                  height: size,
                  fontSize: size * 0.7,
                  borderColor: checked ? checkedColor : uncheckedColor,
                  background: checked ? checkedColor : undefined,
                  color: checkColor,
                }}
              >
                {checked ? '✓' : null}
              </span>
              {option.label}
            </span>
          )
        })}
      </div>
    </div>
  )
}

export function CheckboxWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  if (optionList(config.options).length > 0) return <CheckboxGroupWidget widget={widget} value={value} />
  const checked = isActiveState(value ?? config.value ?? config.state)
  const checkedColor = text(config.checkedColor ?? config.activeColor, HMI_COLORS.accent)
  const uncheckedColor = text(config.uncheckedColor ?? config.inactiveColor, HMI_COLORS.neutral)
  const checkColor = text(config.checkColor ?? config.dotColor, '#ffffff')
  const hasLabel = Boolean(typeof config.label === 'string' ? config.label.trim() : config.label)
  const interactive = onValueChange
    ? {
        role: 'checkbox',
        'aria-checked': checked,
        'aria-label': controlName(widget, t('designer.palette.items.CHECKBOX')),
        'aria-busy': writePending || undefined,
        ...pressHandlers(() => void onValueChange(!checked)),
      }
    : {}

  return (
    <div
      className={withRuntimeControl(
        `flex h-full w-full items-center justify-start ${hasLabel ? 'gap-2 px-2' : 'px-2'} text-sm text-hmi-text-secondary${disabledClass(config)}`,
        Boolean(onValueChange),
        writePending,
      )}
      style={{ color: typeof config.labelColor === 'string' ? config.labelColor : undefined }}
      {...interactive}
    >
      <div
        className="flex items-center justify-center shrink-0 aspect-square max-h-full h-full w-auto"
        style={{ height: '100%', width: 'auto', maxHeight: '100%', maxWidth: '100%' }}
      >
        <svg
          viewBox="0 0 100 100"
          className="aspect-square max-h-full max-w-full w-full h-auto select-none pointer-events-none"
          style={{ width: '100%', height: 'auto', maxWidth: '100%', maxHeight: '100%' }}
          aria-hidden="true"
        >
          <rect
            x="6"
            y="6"
            width="88"
            height="88"
            rx="18"
            fill={checked ? checkedColor : 'currentColor'}
            className={checked ? '' : 'fill-hmi-surface '}
            stroke={checked ? checkedColor : uncheckedColor}
            strokeWidth="8"
          />
          {checked ? (
            <path
              d="M26 50 L42 66 L74 34"
              fill="none"
              stroke={checkColor}
              strokeWidth="11"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
        </svg>
      </div>
      {hasLabel ? <span className="truncate">{text(config.label)}</span> : null}
    </div>
  )
}

export function RockerButtonWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const current = typeof value === 'number' ? value : number(config.value, 0)
  if (onValueChange) {
    const step = finiteOrUndefined(config.step)
    const delta = step !== undefined && step > 0 ? step : 1
    // Clamped to min/max and the step grid: at a bound the button has nothing to write.
    const decreased = clampWriteValue(config, current - delta)
    const increased = clampWriteValue(config, current + delta)
    // No overflow clip on the group (it would cut the hit targets): each button rounds its own outer corners.
    const stepButton = (next: number, label: string, icon: ReactNode, border: string) => (
      <Button
        type="button"
        variant="ghost"
        aria-label={label}
        disabled={next === current}
        onClick={() => void onValueChange(next)}
        className={cn(
          'h-full w-full rounded-none border-hmi-border-subtle p-0 text-inherit shadow-none active:scale-100 ',
          border,
          RUNTIME_HIT_TARGET_CLASS,
        )}
      >
        {icon}
      </Button>
    )
    return (
      <div
        role="group"
        aria-label={controlName(widget, t('designer.palette.items.ROCKER_BUTTON'))}
        aria-busy={writePending || undefined}
        className={cn(
          'grid h-full w-full grid-cols-[2.5rem_1fr_2.5rem] rounded-md border border-hmi-border bg-hmi-surface text-hmi-text ',
          writePending && 'opacity-70',
        )}
      >
        {stepButton(decreased, t('widgets.write.decrease'), <Minus size={16} />, 'rounded-l-[5px] border-r')}
        <span className="grid place-items-center font-mono font-semibold" aria-live="polite">
          {current}
          {text(config.unit)}
        </span>
        {stepButton(increased, t('widgets.write.increase'), <Plus size={16} />, 'rounded-r-[5px] border-l')}
      </div>
    )
  }
  return (
    <div
      className={`grid h-full w-full grid-cols-[2.5rem_1fr_2.5rem] overflow-hidden rounded-md border border-hmi-border bg-hmi-surface text-hmi-text${disabledClass(config)}`}
    >
      <span className="grid place-items-center border-r border-hmi-border-subtle ">
        <Minus size={16} />
      </span>
      <span className="grid place-items-center font-mono font-semibold">
        {current}
        {text(config.unit)}
      </span>
      <span className="grid place-items-center border-l border-hmi-border-subtle ">
        <Plus size={16} />
      </span>
    </div>
  )
}

const SWITCH_SIZES = { sm: { width: 34, height: 18 }, md: { width: 44, height: 24 }, lg: { width: 56, height: 30 } }

export function SwitchWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  // A bound value wins over the static value and state.
  const active = isActiveState(value ?? config.value ?? config.state)
  const hasCustomTextColor = typeof config.textColor === 'string'
  const size = SWITCH_SIZES[config.size === 'sm' || config.size === 'lg' ? config.size : 'md']
  const thumb = size.height - 8
  const stateLabel = text(active ? config.textOn : config.textOff)
  const switchName = text(config.label, t('designer.palette.items.SWITCH'))
  const interactive = onValueChange
    ? {
        role: 'switch',
        'aria-checked': active,
        'aria-label': switchName,
        'aria-busy': writePending || undefined,
        ...pressHandlers(() => void onValueChange(!active)),
      }
    : {}

  return (
    <div
      className={withRuntimeControl(
        `flex h-full w-full items-center justify-center gap-2 text-sm text-hmi-text-secondary${disabledClass(config)}`,
        Boolean(onValueChange),
        writePending,
      )}
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
      {...interactive}
    >
      <span>{text(config.label, t('designer.palette.items.SWITCH'))}</span>
      <span
        className="relative shrink-0 rounded-full transition-colors"
        style={{
          width: size.width,
          height: size.height,
          background: text(active ? config.activeColor : config.inactiveColor, active ? HMI_COLORS.ok : '#cbd5e1'),
        }}
      >
        <span
          className="absolute top-1 rounded-full shadow-sm transition-all"
          style={{
            width: thumb,
            height: thumb,
            left: active ? size.width - thumb - 4 : 4,
            background: text(config.thumbColor, '#ffffff'),
          }}
        />
      </span>
      {stateLabel ? <span className="text-xs font-medium">{stateLabel}</span> : null}
    </div>
  )
}

export function ToggleButtonWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const active = isActiveState(value ?? config.value ?? config.state)
  const hasCustomBg = typeof (active ? config.activeBackground : config.background) === 'string'
  const hasCustomTextColor = typeof (active ? config.activeTextColor : config.textColor) === 'string'
  const hasCustomBorder = typeof config.borderColor === 'string'
  // A native button: click, Space and Enter all arrive as a click.
  const interactive = onValueChange
    ? {
        'aria-pressed': active,
        // Named by its label when set, else by the visible on/off text.
        'aria-label': text(config.label) || undefined,
        'aria-busy': writePending || undefined,
        onClick: () => void onValueChange(!active),
      }
    : {}

  return (
    <Button
      type="button"
      variant="ghost"
      {...interactive}
      className={withRuntimeControl(
        `flex h-full w-full items-center justify-center rounded-lg border px-3 py-0 text-sm font-semibold transition-colors active:scale-100${disabledClass(config)} ${
          active
            ? 'bg-hmi-ok border-hmi-ok text-hmi-surface hover:bg-hmi-ok hover:text-hmi-surface'
            : 'bg-hmi-surface border-hmi-border text-hmi-text-secondary hover:bg-hmi-surface hover:text-hmi-text-secondary'
        }`,
        Boolean(onValueChange),
        writePending,
      )}
      style={{
        background: hasCustomBg ? text(active ? config.activeBackground : config.background) : undefined,
        color: hasCustomTextColor ? text(active ? config.activeTextColor : config.textColor) : undefined,
        borderColor: hasCustomBorder ? text(config.borderColor) : undefined,
      }}
    >
      {active ? text(config.textOn, t('widgets.states.on')) : text(config.textOff, t('widgets.states.off'))}
    </Button>
  )
}

function NumericInput({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const hasCustomBorder = typeof config.borderColor === 'string'
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomDivider = typeof config.dividerColor === 'string'
  const hasCustomUnit = typeof config.unitColor === 'string'
  const current = typeof value === 'number' ? value : typeof config.value === 'number' ? config.value : undefined
  const { draft, draftRef, setDraft } = useDraft()
  const [error, setError] = useState<string | null>(null)
  // Touch panels: an on-screen number pad instead of the system keyboard (`keypad`: auto/always/never).
  const [keypad] = useState(() => usesKeypad(config.keypad))
  const [keypadOpen, setKeypadOpen] = useState(false)

  if (onValueChange) {
    const discard = () => {
      setDraft(null)
      setError(null)
    }
    // Writes `raw` when it is a number within min/max (never clamped, E7); false when refused.
    const submitText = (raw: string): boolean => {
      const parsed = raw.trim() === '' ? Number.NaN : Number(raw.trim().replace(',', '.'))
      if (!Number.isFinite(parsed)) {
        setError(t('widgets.write.invalidNumber'))
        return false
      }
      if (!isWithinWriteLimits(config, parsed)) {
        setError(
          t('widgets.write.outOfRange', {
            min: finiteOrUndefined(config.min) ?? '−∞',
            max: finiteOrUndefined(config.max) ?? '∞',
          }),
        )
        return false
      }
      discard()
      void onValueChange(parsed)
      return true
    }
    // Enter writes the draft.
    const submit = () => {
      const raw = draftRef.current
      if (raw === null) return
      submitText(raw)
    }
    const name = controlName(widget, t('designer.palette.items.INPUT'))
    const openKeypad = () => {
      setError(null)
      setKeypadOpen(true)
    }
    return (
      <>
        {/* The label carries the hit target: inputs have no ::after, and a click on the label focuses the input. */}
        <label className={cn('flex h-full w-full', RUNTIME_HIT_TARGET_CLASS, writePending && 'opacity-70')}>
          <span
            className={cn(
              'flex h-full w-full items-center overflow-hidden rounded-lg border border-hmi-border bg-hmi-surface ',
              error && 'border-hmi-bad ',
            )}
            style={{
              borderColor: hasCustomBorder && !error ? text(config.borderColor) : undefined,
              color: hasCustomTextColor ? text(config.textColor) : undefined,
              background: typeof config.background === 'string' ? config.background : undefined,
              borderRadius: typeof config.radius === 'number' ? config.radius : undefined,
              ...basicFontStyle(config),
            }}
          >
            <input
              inputMode="decimal"
              aria-label={name}
              aria-invalid={error ? true : undefined}
              aria-busy={writePending || undefined}
              value={draft ?? (current === undefined ? '' : inputNumber(current, config.decimals))}
              placeholder={text(config.placeholder)}
              readOnly={keypad}
              onClick={keypad ? openKeypad : undefined}
              onChange={(event) => {
                setDraft(event.target.value)
                setError(null)
              }}
              onKeyDown={(event) => {
                if (keypad && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault()
                  openKeypad()
                } else if (event.key === 'Enter') {
                  event.preventDefault()
                  submit()
                } else if (event.key === 'Escape') {
                  event.preventDefault()
                  discard()
                }
              }}
              onBlur={discard}
              className={cn(
                'h-full min-w-0 flex-1 bg-transparent px-3 text-right font-mono',
                RUNTIME_FOCUS_CLASS,
                hasCustomTextColor ? '' : 'text-hmi-text ',
              )}
            />
            {error ? (
              <span role="alert" title={error} className="max-w-[60%] truncate px-2 text-2xs text-hmi-bad">
                {error}
              </span>
            ) : writePending ? (
              <span role="status" className="truncate px-2 text-2xs text-hmi-text-muted">
                {t('widgets.write.pending')}
              </span>
            ) : text(config.unit) ? (
              <span
                className="border-l border-hmi-border-subtle px-2 text-xs text-hmi-text-muted "
                style={{
                  borderColor: hasCustomDivider ? text(config.dividerColor) : undefined,
                  color: hasCustomUnit ? text(config.unitColor) : undefined,
                }}
              >
                {text(config.unit)}
              </span>
            ) : null}
          </span>
        </label>
        {keypadOpen && (
          <NumericKeypad
            open
            title={name}
            initial={current === undefined ? '' : String(current)}
            unit={text(config.unit) || undefined}
            min={finiteOrUndefined(config.min)}
            max={finiteOrUndefined(config.max)}
            error={error}
            onSubmit={(raw) => {
              if (submitText(raw)) setKeypadOpen(false)
            }}
            onCancel={() => {
              setKeypadOpen(false)
              setError(null)
            }}
          />
        )}
      </>
    )
  }

  return (
    <div
      className={`flex h-full w-full items-center overflow-hidden rounded-lg border border-hmi-border bg-hmi-surface${disabledClass(config)}`}
      style={{
        borderColor: hasCustomBorder ? text(config.borderColor) : undefined,
        color: hasCustomTextColor ? text(config.textColor) : undefined,
        background: typeof config.background === 'string' ? config.background : undefined,
        borderRadius: typeof config.radius === 'number' ? config.radius : undefined,
        ...basicFontStyle(config),
      }}
    >
      <input
        readOnly
        value={current === undefined ? '' : inputNumber(current, config.decimals)}
        placeholder={text(config.placeholder)}
        className={`min-w-0 flex-1 bg-transparent px-3 text-right font-mono outline-hidden ${
          hasCustomTextColor ? '' : 'text-hmi-text '
        }`}
      />
      {text(config.unit) ? (
        <span
          className="border-l border-hmi-border-subtle px-2 text-xs text-hmi-text-muted "
          style={{
            borderColor: hasCustomDivider ? text(config.dividerColor) : undefined,
            color: hasCustomUnit ? text(config.unitColor) : undefined,
          }}
        >
          {text(config.unit)}
        </span>
      ) : null}
    </div>
  )
}

export function SliderWidget({ widget, value: boundValue, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const min = number(config.min, 0)
  const max = number(config.max, 100)
  const value = typeof boundValue === 'number' ? boundValue : number(config.value, min)
  const label = text(config.label)
  const hasCustomTextColor = typeof config.textColor === 'string'
  // Value while dragging; the ref mirrors it for the release handlers.
  const [drag, setDragState] = useState<number | null>(null)
  const dragRef = useRef<number | null>(null)
  const setDrag = (next: number | null) => {
    dragRef.current = next
    setDragState(next)
  }

  if (onValueChange) {
    const step = finiteOrUndefined(config.step)
    const shown = drag ?? value
    // One write per gesture: on release, and only when it differs from the tag value.
    const commit = () => {
      const dragged = dragRef.current
      if (dragged === null) return
      setDrag(null)
      const next = clampWriteValue(config, dragged)
      if (next !== value) void onValueChange(next)
    }
    return (
      <div
        className={cn(
          'flex h-full w-full flex-col justify-center gap-1 px-2 text-xs text-hmi-text-secondary ',
          writePending && 'opacity-70',
        )}
        style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
      >
        {label ? <span className="truncate">{label}</span> : null}
        {/* The range takes the free height (up to 44 px) as its touch target; inputs have no ::after. */}
        <div className="flex min-h-0 flex-1 items-center gap-2">
          <span className="font-mono text-3xs">{min}</span>
          <input
            type="range"
            min={min}
            max={max}
            step={step !== undefined && step > 0 ? step : undefined}
            value={shown}
            aria-label={label || controlName(widget, t('designer.palette.items.SLIDER'))}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={shown}
            aria-busy={writePending || undefined}
            onChange={(event) => setDrag(Number(event.target.value))}
            onPointerUp={commit}
            onKeyUp={commit}
            onBlur={commit}
            className={cn('h-full max-h-11 min-h-6 min-w-0 flex-1 cursor-pointer', RUNTIME_FOCUS_CLASS)}
            style={{ accentColor: text(config.color, HMI_COLORS.accent) }}
          />
          <span className="font-mono text-3xs">{max}</span>
          <span className="font-mono text-hmi-text font-medium">{shown}</span>
        </div>
      </div>
    )
  }

  return (
    <div
      className={`flex h-full w-full flex-col justify-center gap-1 px-2 text-xs text-hmi-text-secondary${disabledClass(config)}`}
      style={{ color: hasCustomTextColor ? text(config.textColor) : undefined }}
    >
      {label ? <span className="truncate">{label}</span> : null}
      <div className="flex items-center gap-2">
        <span className="font-mono text-3xs">{min}</span>
        <input
          type="range"
          readOnly
          min={min}
          max={max}
          value={value}
          aria-label={label || undefined}
          className="min-w-0 flex-1"
          style={{ accentColor: text(config.color, HMI_COLORS.accent) }}
        />
        <span className="font-mono text-3xs">{max}</span>
        <span className="font-mono text-hmi-text font-medium">{value}</span>
      </div>
    </div>
  )
}

import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
const controlIconSet = new Set<string>(iconNames)

export function NavigationButtonWidget({ widget, onNavigate, values, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const popup = widget.type.toUpperCase() === 'POPUP_BUTTON'
  const targetScreenId = text(config.targetScreenId)
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomBorder = typeof config.borderColor === 'string'
  const hasCustomBg = typeof config.background === 'string'

  const iconName = text(config.icon)
  const IconComponent =
    iconName && controlIconSet.has(iconName as IconName) ? (
      <DynamicIcon
        name={iconName as IconName}
        size={typeof config.iconSize === 'number' ? config.iconSize : 18}
        className="shrink-0"
      />
    ) : null

  const contentAlign = config.contentAlign === 'start' ? 'justify-start px-3' : 'justify-center px-3'
  // Runtime: the item picked last in its group, else the one targeting the shown screen, else the designed one.
  const navigation = useNavigationSelection()
  const groupId = widget.parentWidgetId ?? ''
  const clickAction = findClickScreenAction(widget.actions)
  const actionTarget =
    getWidgetActionName(clickAction) === WIDGET_ACTION_NAVIGATE_SCREEN ? clickAction?.target?.trim() : undefined
  const destination = targetScreenId || actionTarget
  const picked = runtime ? navigation?.selected[groupId] : undefined
  const isActive =
    picked !== undefined
      ? picked === widget.id
      : runtime && !popup && destination && navigation?.screenId
        ? destination === navigation.screenId
        : config.active === true
  const activeBg = typeof config.activeBackground === 'string' ? config.activeBackground : HMI_COLORS.accent
  const activeColor = typeof config.activeTextColor === 'string' ? config.activeTextColor : '#ffffff'

  // Badge value handling (bound tag or config)
  let badgeText: string | null = null
  const sampleAllowed = useWidgetSampleMode(runtime)
  const badgeVal =
    values?.badge !== undefined
      ? values.badge
      : config.badge !== undefined
        ? config.badge
        : sampleAllowed
          ? config.sampleBadge
          : undefined
  if (badgeVal !== undefined && badgeVal !== null && badgeVal !== '') {
    const num = Number(badgeVal)
    if (Number.isFinite(num)) {
      if (num === 0 && config.hideZeroBadge !== false) {
        badgeText = null
      } else if (num > 99) {
        badgeText = '99+'
      } else {
        badgeText = String(num)
      }
    } else {
      badgeText = String(badgeVal)
    }
  }

  const isConfigured = Boolean(targetScreenId)

  return (
    <Button
      type="button"
      variant="ghost"
      className={cn(
        'flex h-full w-full items-center gap-2.5 rounded-xl border border-transparent py-0 text-sm font-medium transition shadow-xs active:scale-100 disabled:pointer-events-auto disabled:opacity-100',
        contentAlign,
        isActive
          ? 'text-hmi-surface hover:text-hmi-surface'
          : hasCustomBg
            ? 'text-inherit hover:bg-hmi-surface/10 hover:text-inherit'
            : 'text-hmi-text-secondary hover:bg-hmi-surface-muted hover:text-hmi-text-secondary',
        // The "no target yet" hint is a designer aid; runtime and previews stay clean.
        !isConfigured && !runtime && 'border-dashed border-hmi-border opacity-80 disabled:opacity-80',
        config.disabled === true && 'cursor-default opacity-50 disabled:opacity-50',
      )}
      style={{
        color: isActive ? activeColor : hasCustomTextColor ? text(config.textColor) : undefined,
        borderColor: hasCustomBorder ? text(config.borderColor) : undefined,
        background: isActive ? activeBg : hasCustomBg ? text(config.background) : undefined,
        fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
        fontWeight: typeof config.fontWeight === 'number' ? config.fontWeight : isActive ? 600 : undefined,
        gap: typeof config.iconGap === 'number' ? config.iconGap : undefined,
        boxShadow: isActive && config.activeGlow !== false ? `0 6px 16px -6px ${activeBg}` : undefined,
      }}
      aria-current={isActive && !popup ? 'page' : undefined}
      onClick={() => {
        if (runtime && !popup) navigation?.select(groupId, widget.id)
        if (targetScreenId) onNavigate?.(targetScreenId)
      }}
      // At runtime an unwired button still takes the pick, so template menus respond in preview.
      disabled={config.disabled === true || ((popup || !runtime) && (!targetScreenId || !onNavigate))}
      title={!isConfigured ? t('widgets.navigation.unset', 'Chưa chọn màn hình đích') : undefined}
    >
      {IconComponent}
      <span className="truncate flex-1 text-left">
        {text(config.text, popup ? t('widgets.fallback.openPopup') : t('widgets.fallback.openScreen'))}
      </span>
      {badgeText && (
        <span
          className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-hmi-bad px-1.5 text-2xs font-bold text-hmi-surface shadow-xs"
          aria-label={t('widgets.navigation.badge', '{{badge}} cảnh báo', { badge: badgeText })}
        >
          {badgeText}
        </span>
      )}
      {config.showIcon === false ? null : popup ? (
        <ExternalLink size={15} className="shrink-0" />
      ) : (
        <ChevronRight size={15} className="shrink-0 opacity-60" />
      )}
    </Button>
  )
}
