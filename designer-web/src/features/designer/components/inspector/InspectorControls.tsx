import { ChevronDown, RotateCcw } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { joinColor, splitColor } from './color-value.utils'
import { INSPECTOR_FIELD_CLASS, INSPECTOR_ROW_LABEL_CLASS } from './inspector-styles'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { INSPECTOR_FONT_SIZES } from '../../constants/inspector.constants'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Switch } from '@/common/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { FigmaColorPill, FigmaNumberField } from '../FigmaField'
import { GlossaryTokenChips } from './GlossaryTokenChips'

/*
 * Compact, Figma-like controls of the inspector: a short label above a
 * full-width control. Every control gets the visible label as its accessible
 * name.
 */

const ROW_LABEL_CLASS_NAME = INSPECTOR_ROW_LABEL_CLASS

/**
 * Labelled row. With room (a full-width row) the label sits on the left and
 * the control on the right, so every property takes one line; in a narrow
 * slot (half of a pair) the label stacks above the control. The switch is a
 * container query, so call sites need no layout prop. An empty label shows
 * only the controls.
 */
export function PropRow({
  label,
  labelId,
  children,
  className,
}: {
  label: string
  /** id of the label, for controls named by `aria-labelledby`. */
  labelId?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('@container min-w-0', className)}>
      <div className="flex min-w-0 flex-col gap-1 @min-[13rem]:flex-row @min-[13rem]:items-center @min-[13rem]:gap-2">
        {label && (
          <SimpleTooltip content={label} side="left">
            <span
              id={labelId}
              className={cn(
                ROW_LABEL_CLASS_NAME,
                '@min-[13rem]:line-clamp-2 @min-[13rem]:w-[34%] @min-[13rem]:shrink-0 @min-[13rem]:whitespace-normal @min-[13rem]:leading-tight',
              )}
            >
              {label}
            </span>
          </SimpleTooltip>
        )}
        <div className="flex min-w-0 flex-1 items-center gap-1.5">{children}</div>
      </div>
    </div>
  )
}

/** Two controls side by side without a row label (e.g. X / Y, W / H). */
export function PropPair({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-1.5">{children}</div>
}

export function TextControl({
  label,
  value,
  onChange,
  placeholder,
  mono,
  commitOnBlur,
  enableSymbols,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  mono?: boolean
  /** Only report the value when the field loses focus or Enter is pressed. */
  enableSymbols?: boolean
  commitOnBlur?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const input = (
    <Input
      enableSymbols={enableSymbols}
      aria-label={label}
      value={draft ?? value}
      placeholder={placeholder}
      onChange={(event) => (commitOnBlur ? setDraft(event.target.value) : onChange(event.target.value))}
      onBlur={() => {
        if (draft !== null && draft !== value) onChange(draft)
        setDraft(null)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
      className={cn(INSPECTOR_FIELD_CLASS, 'px-2.5', mono && 'font-mono')}
    />
  )
  return (
    <PropRow label={label}>
      {enableSymbols ? (
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {input}
          <GlossaryTokenChips value={draft ?? value} />
        </div>
      ) : (
        input
      )}
    </PropRow>
  )
}

export function NumberControl({
  label,
  value,
  onChange,
  min,
  max,
  step,
  unit,
  prefix,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  unit?: string
  prefix?: ReactNode
}) {
  return (
    <PropRow label={label}>
      <FigmaNumberField
        ariaLabel={label}
        prefix={prefix}
        value={value}
        min={min}
        max={max}
        step={step}
        unit={unit}
        onChange={onChange}
      />
    </PropRow>
  )
}

export interface ControlOption<T extends string = string> {
  value: T
  label: string
  icon?: ReactNode
  disabled?: boolean
  title?: string
}

export function SelectControl<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled,
}: {
  label: string
  value: T
  options: readonly ControlOption<T>[]
  onChange: (value: T) => void
  placeholder?: string
  disabled?: boolean
}) {
  return (
    <PropRow label={label}>
      <CompactSelect
        label={label}
        value={value}
        options={options}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
      />
    </PropRow>
  )
}

/** Select without a row (for use inside a custom row). Radix forbids `''` as item value, so it maps to `__none`. */
export function CompactSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled,
  className,
}: {
  label: string
  value: T
  options: readonly ControlOption<T>[]
  onChange: (value: T) => void
  placeholder?: string
  disabled?: boolean
  className?: string
}) {
  const encode = (item: string) => (item === '' ? '__none' : item)
  return (
    <Select
      disabled={disabled}
      value={encode(value)}
      onValueChange={(next) => onChange((next === '__none' ? '' : next) as T)}
    >
      <SelectTrigger
        aria-label={label}
        className={cn('h-8.5 min-w-0 border-input/80 bg-field/70 px-2.5 text-xs', className)}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="text-xs">
        {options.map((option) => (
          <SelectItem key={option.value} value={encode(option.value)} className="text-xs">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function ColorControl({
  label,
  value,
  onChange,
  fallback,
  onClear,
  alpha = false,
  opacity,
  onOpacityChange,
}: {
  label: string
  /** `undefined` means "not set": the control shows `fallback` and offers no reset. */
  value: string | undefined
  onChange: (value: string) => void
  /** Colour shown while `value` is not set; use the colour the widget really draws. */
  fallback?: string
  /** Removes the value so the widget default applies again; shows a reset button when set. */
  onClear?: () => void
  /** Adds an opacity field stored inside the colour (`#RRGGBBAA`). */
  alpha?: boolean
  /** Separate opacity channel (legacy rows whose opacity is its own config key). */
  opacity?: number
  onOpacityChange?: (opacity: number) => void
}) {
  const { t } = useTranslation()
  const shown = value ?? fallback ?? '#000000'
  const split = splitColor(shown)
  const separateOpacity = onOpacityChange !== undefined
  return (
    <PropRow label={label}>
      <FigmaColorPill
        ariaLabel={label}
        color={alpha ? split.hex : shown}
        opacity={separateOpacity ? opacity : alpha ? split.alpha : undefined}
        onChangeColor={
          alpha ? (next) => onChange(joinColor(next.toUpperCase(), split.alpha === 0 ? 1 : split.alpha)) : onChange
        }
        onChangeOpacity={
          separateOpacity ? onOpacityChange : alpha ? (next) => onChange(joinColor(split.hex, next)) : undefined
        }
        className="min-w-0 flex-1"
        trailing={
          onClear && value !== undefined ? (
            <SimpleTooltip content={t('designer.inspector.resetValue', { name: label })}>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={onClear}
                aria-label={t('designer.inspector.resetValue', { name: label })}
                className="-mr-1 ml-1 h-6 w-5 shrink-0 text-muted-foreground hover:text-foreground"
              >
                <RotateCcw size={11} />
              </Button>
            </SimpleTooltip>
          ) : undefined
        }
      />
    </PropRow>
  )
}

/** Font size: a number field plus a menu of the usual sizes. */
export function FontSizeControl({
  label,
  value,
  onChange,
  min = 6,
  max = 256,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
}) {
  const { t } = useTranslation()
  return (
    <PropRow label={label}>
      <FigmaNumberField
        prefix="T"
        ariaLabel={label}
        value={value}
        min={min}
        max={max}
        unit="px"
        onChange={onChange}
        className="min-w-0 flex-1"
      />
      <DropdownMenu>
        <SimpleTooltip content={t('designer.inspector.fontSizePresets', { name: label })}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              aria-label={t('designer.inspector.fontSizePresets', { name: label })}
              className="h-8.5 w-8 shrink-0 border-input/80 bg-field/70 text-muted-foreground"
            >
              <ChevronDown size={13} />
            </Button>
          </DropdownMenuTrigger>
        </SimpleTooltip>
        <DropdownMenuContent align="end" className="max-h-64 min-w-20 overflow-y-auto text-xs">
          {INSPECTOR_FONT_SIZES.map((size) => (
            <DropdownMenuItem key={size} onSelect={() => onChange(size)} className={value === size ? 'font-bold' : ''}>
              {size} px
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </PropRow>
  )
}

export function ToggleControl({
  label,
  value,
  onChange,
}: {
  label: string
  value: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="flex min-h-7 items-center justify-between gap-2">
      <span className={INSPECTOR_ROW_LABEL_CLASS}>{label}</span>
      <Switch checked={value} onCheckedChange={onChange} aria-label={label} size="sm" />
    </div>
  )
}

/** Mutually exclusive choice shown as a compact button strip (icons or short text). */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel,
}: {
  label: string
  value: T
  options: readonly ControlOption<T>[]
  onChange: (value: T) => void
  /** Use inside a `PropRow` that already shows the label. */
  hideLabel?: boolean
}) {
  const groupId = useId()
  const strip = (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(next) => {
        // A single group may emit '' when the active item is clicked again; keep the choice.
        if (next) onChange(next as T)
      }}
      aria-labelledby={hideLabel ? undefined : groupId}
      aria-label={hideLabel ? label : undefined}
      className="h-7 min-w-0 flex-1 gap-0.5 rounded-md bg-muted/60 p-0.5"
    >
      {options.map((option) => (
        <SimpleTooltip key={option.value} content={option.title ?? option.label}>
          <ToggleGroupItem
            value={option.value}
            aria-label={option.label}
            disabled={option.disabled}
            className={cn(
              'h-6 min-w-0 flex-1 rounded-lg px-1 text-2xs font-medium text-muted-foreground shadow-none',
              'hover:bg-accent hover:text-foreground',
              'data-[state=on]:bg-primary/12 data-[state=on]:font-semibold data-[state=on]:text-primary data-[state=on]:hover:bg-primary/12 data-[state=on]:hover:text-primary dark:data-[state=on]:bg-primary/25',
            )}
          >
            {option.icon ?? <span className="truncate">{option.label}</span>}
          </ToggleGroupItem>
        </SimpleTooltip>
      ))}
    </ToggleGroup>
  )
  if (hideLabel) return strip
  return (
    <PropRow label={label} labelId={groupId}>
      {strip}
    </PropRow>
  )
}

/** Small muted hint below a group of controls. */
export function InspectorHint({ children }: { children: ReactNode }) {
  return <p className="text-3xs leading-relaxed text-muted-foreground">{children}</p>
}
