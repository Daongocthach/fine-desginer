import { useId, useState, type ReactNode } from 'react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Switch } from '@/common/components/ui/switch'
import { cn } from '@/utils/cn'
import { FigmaColorPill, FigmaNumberField } from '../FigmaField'

/*
 * Compact, Figma-like controls of the inspector: a short label above a
 * full-width control. Every control gets the visible label as its accessible
 * name.
 */

const ROW_LABEL_CLASS_NAME = 'block truncate text-[11px] font-medium text-primary/80 select-none'

/** Labelled row: `label` on top, control(s) below at full width. An empty label shows only the controls. */
export function PropRow({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      {label && (
        <span className={ROW_LABEL_CLASS_NAME} title={label}>
          {label}
        </span>
      )}
      <div className="flex min-w-0 items-center gap-1.5">{children}</div>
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
  return (
    <PropRow label={label}>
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
        className={cn('h-8.5 rounded-lg border-input/80 bg-field/70 px-2.5 text-xs', mono && 'font-mono')}
      />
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
        className={cn('h-8.5 min-w-0 rounded-lg border-input/80 bg-field/70 px-2.5 text-xs', className)}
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
  opacity,
  onOpacityChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  opacity?: number
  onOpacityChange?: (opacity: number) => void
}) {
  return (
    <PropRow label={label}>
      <FigmaColorPill
        ariaLabel={label}
        color={value}
        opacity={opacity}
        onChangeColor={onChange}
        onChangeOpacity={onOpacityChange}
        className="min-w-0 flex-1"
      />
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
      <span className="truncate text-[11px] font-medium text-primary/80 select-none">{label}</span>
      <Switch checked={value} onCheckedChange={onChange} aria-label={label} className="origin-right scale-75" />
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
    <div
      role="radiogroup"
      aria-labelledby={hideLabel ? undefined : groupId}
      aria-label={hideLabel ? label : undefined}
      className="flex h-7 min-w-0 flex-1 items-center gap-0.5 rounded-md bg-muted/60 p-0.5"
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <Button
            key={option.value}
            type="button"
            variant="ghost"
            role="radio"
            aria-checked={active}
            aria-label={option.label}
            title={option.title ?? option.label}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'h-6 min-w-0 flex-1 rounded-[5px] px-1 text-[11px] font-medium shadow-none active:scale-100',
              active
                ? 'bg-background text-foreground shadow-xs hover:bg-background'
                : 'text-muted-foreground hover:bg-transparent hover:text-foreground',
            )}
          >
            {option.icon ?? <span className="truncate">{option.label}</span>}
          </Button>
        )
      })}
    </div>
  )
  if (hideLabel) return strip
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span id={groupId} className={ROW_LABEL_CLASS_NAME} title={label}>
        {label}
      </span>
      {strip}
    </div>
  )
}

/** Small muted hint below a group of controls. */
export function InspectorHint({ children }: { children: ReactNode }) {
  return <p className="text-[10px] leading-relaxed text-muted-foreground">{children}</p>
}
