import { memo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  ChevronDown,
  MoreHorizontal,
  Palette,
  SlidersHorizontal,
  Trash2,
  Zap,
} from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { DesignerWidget, WidgetBinding, WidgetConfig } from '@/features/widgets/types'
import { isBindingWritable, WRITABLE_CONTROL_TYPES } from '@/features/widgets/utils/binding-write.utils'
import { cn } from '@/utils/cn'
import { useSimulatorOverrides, useSimulatorStatus } from '../hooks/useSimulatorValues'
import { bindingPropertyLabel } from '../utils/binding.utils'
import { isColorBindingProperty } from '../utils/color-binding.utils'
import type { TagOption } from '../utils/tag-picker.utils'
import { ForceValueDialog } from './ForceValueDialog'
import { TagPicker } from './TagPicker'

type BindingMode = 'READ' | 'WRITE' | 'TWO_WAY'

function hasTransform(binding: WidgetBinding): boolean {
  const transform = (binding.transform ?? binding.config ?? {}) as WidgetConfig
  return Object.entries(transform).some(([, value]) =>
    Array.isArray(value) ? value.length > 0 : value !== undefined && value !== '' && value !== null,
  )
}

interface BindingCardProps {
  projectId?: string
  widget: DesignerWidget
  binding: WidgetBinding
  index: number
  tags: readonly TagOption[]
  tagById: Map<string, TagOption>
  availableProperties: string[]
  duplicate: boolean
  disabled: boolean
  onUpdate: (index: number, patch: Partial<WidgetBinding>) => void
  onRemove: (index: number) => void
  onOpenTransform: (index: number) => void
}

export const BindingCard = memo(function BindingCard({
  projectId,
  widget,
  binding,
  index,
  tags,
  tagById,
  availableProperties,
  duplicate,
  disabled,
  onUpdate,
  onRemove,
  onOpenTransform,
}: BindingCardProps) {
  const { t } = useTranslation()
  const tag = binding.tagId ? tagById.get(binding.tagId) : undefined
  const tagName = tag?.name ?? binding.tagId ?? '—'
  const simulatorStatus = useSimulatorStatus()
  const overrides = useSimulatorOverrides()
  const forced = binding.tagId ? overrides.values[binding.tagId] : undefined
  const [forceDialogOpen, setForceDialogOpen] = useState(false)
  const number = index + 1

  const widgetType = widget.type.toUpperCase()
  const isWritableType = WRITABLE_CONTROL_TYPES.includes(widgetType)
  const isValueProp = binding.property === 'value'
  const tagAccess = tag?.access?.toUpperCase()
  const isTagWritable = tagAccess === undefined || tagAccess === 'WRITE' || tagAccess === 'READ_WRITE'
  const canWriteMode = isWritableType && isValueProp && isTagWritable
  const writeDisabledReason =
    !isWritableType || !isValueProp
      ? t('designer.binding.writeNotSupported')
      : !isTagWritable
        ? t('designer.binding.tagReadOnly')
        : undefined
  const mode = (binding.bindingType ?? 'READ') as BindingMode
  const writesWithRules = !isBindingWritable(binding) && (mode === 'WRITE' || mode === 'TWO_WAY')
  const transformed = hasTransform(binding)
  const canForce = simulatorStatus !== 'idle' && Boolean(binding.tagId) && mode !== 'WRITE'

  // Properties of the widget, plus the current one if it is not in the list (older bindings).
  const properties =
    binding.property && !availableProperties.includes(binding.property)
      ? [...availableProperties, binding.property]
      : availableProperties
  const propertyLabel = binding.property ? bindingPropertyLabel(t, binding.property) : '—'

  const modes: Array<{ value: BindingMode; label: string; icon: typeof ArrowDown; enabled: boolean }> = [
    { value: 'READ', label: t('designer.properties.bindingRead'), icon: ArrowDown, enabled: true },
    { value: 'WRITE', label: t('designer.properties.bindingWrite'), icon: ArrowUp, enabled: canWriteMode },
    { value: 'TWO_WAY', label: t('designer.properties.bindingTwoWay'), icon: ArrowLeftRight, enabled: canWriteMode },
  ]

  return (
    <li className="group space-y-1.5 border-b border-border/50 py-2.5 first:pt-0 last:border-b-0 last:pb-0">
      <ForceValueDialog
        open={forceDialogOpen}
        tagName={tagName}
        initialValue={forced === undefined ? '' : String(forced)}
        onOpenChange={setForceDialogOpen}
        onSubmit={(value) => {
          if (!binding.tagId) return
          if (value === undefined) {
            overrides.setValue(binding.tagId, undefined)
            return
          }
          const num = Number(value)
          overrides.setValue(
            binding.tagId,
            value === 'true' ? true : value === 'false' ? false : Number.isFinite(num) ? num : value,
          )
        }}
      />

      {/* Row 1: property → direction → options & delete */}
      <div className="flex items-center gap-1">
        <DropdownMenu modal={false}>
          <SimpleTooltip content={duplicate ? t('designer.binding.duplicateProperty') : binding.property}>
            <DropdownMenuTrigger asChild disabled={disabled}>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                aria-label={t('designer.binding.propertyOf', { index: number })}
                className={cn(
                  'h-7 min-w-0 flex-1 justify-between gap-1 px-1.5 text-xs font-medium text-foreground hover:bg-accent active:scale-100',
                  duplicate && 'bg-warning/10 text-warning',
                )}
              >
                <span className="truncate">{propertyLabel}</span>
                <ChevronDown size={12} aria-hidden="true" className="shrink-0 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
          </SimpleTooltip>
          <DropdownMenuContent align="start" className="max-h-64 w-48 overflow-y-auto text-xs">
            {properties.map((prop) => (
              <DropdownMenuItem key={prop} onSelect={() => onUpdate(index, { property: prop })}>
                <Check className={cn('mr-1.5 h-3.5 w-3.5 text-foreground', prop !== binding.property && 'invisible')} />
                <span className="flex-1 truncate">{bindingPropertyLabel(t, prop)}</span>
                <span className="ml-2 font-mono text-3xs text-muted-foreground">{prop}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <ToggleGroup
          type="single"
          value={mode}
          onValueChange={(value) => value && onUpdate(index, { bindingType: value as BindingMode })}
          aria-label={t('designer.binding.modeOf', { index: number })}
          className="h-7 shrink-0 gap-0.5 rounded-md border border-input bg-transparent p-0.5"
        >
          {modes.map(({ value, label, icon: Icon, enabled }) => {
            const active = mode === value
            const title = enabled ? label : `${label} — ${writeDisabledReason ?? ''}`
            return (
              <SimpleTooltip key={value} content={title}>
                <span className="inline-flex">
                  <ToggleGroupItem
                    value={value}
                    aria-label={label}
                    disabled={disabled || (!enabled && !active)}
                    className={cn(
                      'h-5 w-6 min-w-0 px-0 text-muted-foreground hover:bg-transparent hover:text-foreground',
                      'data-[state=on]:bg-accent data-[state=on]:text-foreground data-[state=on]:hover:bg-accent data-[state=on]:hover:text-foreground',
                    )}
                  >
                    <Icon size={12} aria-hidden="true" />
                  </ToggleGroupItem>
                </span>
              </SimpleTooltip>
            )
          })}
        </ToggleGroup>

        <DropdownMenu modal={false}>
          <SimpleTooltip content={t('designer.binding.moreOf', { index: number })}>
            <DropdownMenuTrigger asChild disabled={disabled}>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('designer.binding.moreOf', { index: number })}
                className={cn(
                  'relative h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground',
                  transformed && 'text-foreground',
                )}
              >
                {transformed ? <SlidersHorizontal size={13} /> : <MoreHorizontal size={14} />}
                {forced !== undefined && (
                  <span aria-hidden="true" className="absolute right-0.5 top-0.5 size-1.5 rounded-full bg-warning" />
                )}
              </Button>
            </DropdownMenuTrigger>
          </SimpleTooltip>
          <DropdownMenuContent align="end" className="w-52 text-xs">
            <DropdownMenuItem onSelect={() => onOpenTransform(index)}>
              <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
              <span className="flex-1">{t('designer.binding.guide.title')}</span>
              {transformed && <Check className="h-3.5 w-3.5 text-foreground" />}
            </DropdownMenuItem>
            {canForce && (
              <DropdownMenuItem onSelect={() => setForceDialogOpen(true)}>
                <Zap className="mr-1.5 h-3.5 w-3.5" />
                <span className="flex-1">{t('designer.binding.forceValue')}</span>
                {forced !== undefined && <span className="font-mono text-3xs">{String(forced)}</span>}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <SimpleTooltip content={t('designer.properties.deleteBinding')}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('designer.properties.deleteBindingIndex', { index: number })}
            onClick={() => onRemove(index)}
            disabled={disabled}
            className="h-7 w-6 shrink-0 text-muted-foreground opacity-50 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100"
          >
            <Trash2 size={13} />
          </Button>
        </SimpleTooltip>
      </div>

      {/* Row 2: full-width searchable tag picker */}
      <TagPicker
        projectId={projectId}
        tags={tags}
        value={binding.tagId}
        disabled={disabled}
        ariaLabel={t('designer.binding.tagOf', { index: number })}
        onChange={(tagId) => onUpdate(index, { tagId })}
        className="w-full"
      />

      {(transformed || forced !== undefined || isColorBindingProperty(binding.property)) && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {isColorBindingProperty(binding.property) && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={disabled}
              onClick={() => onOpenTransform(index)}
            >
              <Palette size={12} aria-hidden="true" />
              {t('designer.binding.colorRules')}
            </Button>
          )}
          {transformed && !isColorBindingProperty(binding.property) && (
            <Badge variant="outline" className="h-5 gap-1 px-1.5 text-3xs font-normal text-muted-foreground">
              <SlidersHorizontal size={10} aria-hidden="true" />
              {t('designer.binding.guide.title')}
            </Badge>
          )}
          {forced !== undefined && (
            <Badge variant="warning" className="h-5 gap-1 px-1.5 font-mono text-3xs">
              <Zap size={10} aria-hidden="true" />
              {String(forced)}
            </Badge>
          )}
        </div>
      )}
      {writesWithRules && (
        <p className="px-0.5 text-3xs leading-snug text-warning">{t('designer.binding.writeWithRules')}</p>
      )}
    </li>
  )
})
