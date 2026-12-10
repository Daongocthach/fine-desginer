import { memo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, SlidersHorizontal, TriangleAlert, X, Zap } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Label } from '@/common/components/ui/label'
import { Switch } from '@/common/components/ui/switch'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { DesignerWidget, WidgetBinding } from '@/features/widgets/types'
import { isBindingWritable, WRITABLE_CONTROL_TYPES } from '@/features/widgets/utils/binding-write.utils'
import { cn } from '@/utils/cn'
import { useSimulatorOverrides, useSimulatorStatus, useSimulatorTagValues } from '../hooks/useSimulatorValues'
import { bindingPropertyLabel } from '../utils/binding.utils'
import { bindingTransformOf, bindingTransformSummary, formatLiveValue } from '../utils/binding-summary.utils'
import { isColorBindingProperty } from '../utils/color-binding.utils'
import type { TagOption } from '../utils/tag-picker.utils'
import { ForceValueDialog } from './ForceValueDialog'
import { InlineColorRules } from './color-rules/InlineColorRules'
import { TagPicker } from './TagPicker'
import { InspectorIconButton } from './inspector/InspectorButtons'

export interface BindingPropertyRowProps {
  projectId?: string
  widget: DesignerWidget
  property: string
  /** The binding that drives `property`; absent while the property is not bound. */
  binding?: WidgetBinding
  /** Position of `binding` in the widget's bindings. */
  index?: number
  tags: readonly TagOption[]
  tagById: Map<string, TagOption>
  /** The widget's main property, drawn a little stronger. */
  primary?: boolean
  /** A binding no longer used at runtime (another one drives the same property). */
  unused?: boolean
  disabled: boolean
  onBind: (property: string, tagId: string, index?: number) => void
  onUpdate: (index: number, patch: Partial<WidgetBinding>) => void
  onRemove: (index: number) => void
  onOpenTransform: (index: number) => void
}

/**
 * One property of the widget and the tag that drives it. An unbound property is
 * an empty slot to click; a bound one shows the tag, its live value, a one-line
 * summary of how the value is shown, and (for controls) whether it writes back.
 */
export const BindingPropertyRow = memo(function BindingPropertyRow({
  projectId,
  widget,
  property,
  binding,
  index,
  tags,
  tagById,
  primary = false,
  unused = false,
  disabled,
  onBind,
  onUpdate,
  onRemove,
  onOpenTransform,
}: BindingPropertyRowProps) {
  const { t } = useTranslation()
  const label = bindingPropertyLabel(t, property)
  const tagId = binding?.tagId
  const tag = tagId ? tagById.get(tagId) : undefined
  const missing = Boolean(tagId && !tag && tags.length > 0)
  const simulatorStatus = useSimulatorStatus()
  const liveValues = useSimulatorTagValues()
  const overrides = useSimulatorOverrides()
  const [forceOpen, setForceOpen] = useState(false)
  const bound = binding !== undefined && index !== undefined
  const at = index ?? -1
  const rowName = t('designer.binding.rowOf', { property: label })

  const mode = binding?.bindingType ?? 'READ'
  const tagAccess = tag?.access?.toUpperCase()
  const tagWritable = tagAccess === undefined || tagAccess === 'WRITE' || tagAccess === 'READ_WRITE'
  const canWrite = WRITABLE_CONTROL_TYPES.includes(widget.type.toUpperCase()) && property === 'value' && tagWritable
  const writes = mode === 'WRITE' || mode === 'TWO_WAY'
  const transform = binding ? bindingTransformOf(binding) : {}
  const summary = bindingTransformSummary(t, transform)
  const colorProperty = isColorBindingProperty(property)
  const forced = tagId ? overrides.values[tagId] : undefined
  const running = simulatorStatus !== 'idle'
  const live = tagId && running ? liveValues[tagId] : undefined

  const slot = (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      disabled={disabled}
      aria-label={t('designer.binding.pickTagFor', { property: label })}
      className="flex h-7 w-full min-w-0 items-center justify-start gap-1 rounded-md border border-dashed border-border/70 px-2 font-normal active:scale-100 text-left text-xs text-muted-foreground transition-colors hover:border-primary/60 hover:bg-primary/5 hover:text-primary disabled:pointer-events-none disabled:opacity-50"
    >
      <Plus size={12} aria-hidden="true" className="shrink-0" />
      <span className="truncate">{t('designer.binding.pickTag')}</span>
    </Button>
  )

  const chip = (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      disabled={disabled}
      aria-label={t('designer.binding.changeTagFor', { property: label })}
      className={cn(
        'flex h-7 w-full min-w-0 items-center justify-between gap-2 rounded-md border px-2 text-left text-xs font-normal transition-colors active:scale-100 disabled:pointer-events-none disabled:opacity-60',
        missing
          ? 'border-destructive/50 bg-destructive/5 text-destructive'
          : unused
            ? 'border-warning/50 bg-warning/5 text-muted-foreground line-through'
            : 'border-primary/30 bg-primary/5 text-foreground hover:border-primary/60',
      )}
    >
      <span className="flex min-w-0 items-center gap-1">
        {missing && <TriangleAlert size={12} aria-hidden="true" className="shrink-0" />}
        <span className="truncate font-medium">
          {missing ? t('designer.problems.missingTag') : (tag?.name ?? tagId)}
        </span>
      </span>
      {live && <span className="shrink-0 font-mono text-2xs text-muted-foreground">{formatLiveValue(live.value)}</span>}
    </Button>
  )

  return (
    <li className="group space-y-1 py-1">
      {bound && tagId && (
        <ForceValueDialog
          open={forceOpen}
          tagName={tag?.name ?? tagId}
          initialValue={forced === undefined ? '' : String(forced)}
          onOpenChange={setForceOpen}
          onSubmit={(value) => {
            if (value === undefined) return overrides.setValue(tagId, undefined)
            const num = Number(value)
            overrides.setValue(
              tagId,
              value === 'true' ? true : value === 'false' ? false : Number.isFinite(num) && value !== '' ? num : value,
            )
          }}
        />
      )}

      <div className="flex items-center gap-1.5" role="group" aria-label={rowName}>
        <SimpleTooltip content={`${label} · ${property}`}>
          <span
            className={cn(
              'w-20 shrink-0 truncate px-0.5 text-xs',
              primary ? 'font-semibold text-foreground' : 'text-muted-foreground',
              bound && !primary && 'text-foreground',
            )}
          >
            {label}
          </span>
        </SimpleTooltip>
        <TagPicker
          projectId={projectId}
          tags={tags}
          value={tagId}
          disabled={disabled}
          className="min-w-0 flex-1"
          onChange={(next) => onBind(property, next, index)}
          trigger={bound ? chip : slot}
        />
        {bound && running && mode !== 'WRITE' && (
          <SimpleTooltip content={t('designer.binding.forceValue')}>
            <InspectorIconButton
              type="button"
              aria-label={t('designer.binding.forceValueFor', { property: label })}
              onClick={() => setForceOpen(true)}
              className={cn(forced !== undefined && 'text-warning')}
            >
              <Zap size={13} />
            </InspectorIconButton>
          </SimpleTooltip>
        )}
        {bound && (
          <SimpleTooltip content={t('designer.binding.unbind')}>
            <InspectorIconButton
              tone="danger"
              type="button"
              aria-label={t('designer.binding.unbindFor', { property: label })}
              onClick={() => onRemove(at)}
              disabled={disabled}
              className="opacity-40 group-hover:opacity-100 focus-visible:opacity-100"
            >
              <X size={13} />
            </InspectorIconButton>
          </SimpleTooltip>
        )}
      </div>

      {bound && !unused && (
        <div className="ml-[5.375rem] space-y-1">
          {colorProperty ? (
            <InlineColorRules
              transform={transform}
              tagDataType={tag?.dataType}
              liveValue={live?.value}
              disabled={disabled}
              onChange={(next) => onUpdate(at, { transform: next, config: next })}
              onAdvanced={() => onOpenTransform(at)}
            />
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={disabled}
              onClick={() => onOpenTransform(at)}
              className={cn(
                'flex h-auto max-w-full items-center justify-start gap-1 rounded px-0 py-0 text-2xs font-normal hover:bg-transparent active:bg-transparent transition-colors hover:text-primary disabled:pointer-events-none',
                summary ? 'text-foreground/80' : 'text-muted-foreground',
              )}
            >
              <SlidersHorizontal size={11} aria-hidden="true" className="shrink-0" />
              <span className="truncate">{summary || t('designer.binding.addHandling')}</span>
              {summary && <span className="shrink-0 text-primary">{t('designer.binding.edit')}</span>}
            </Button>
          )}
          {forced !== undefined && (
            <p className="flex items-center gap-1 font-mono text-2xs text-warning">
              <Zap size={10} aria-hidden="true" />
              {String(forced)}
            </p>
          )}
          {(canWrite || writes) && (
            <Label className="flex items-center gap-1.5 text-2xs font-normal text-muted-foreground">
              <Switch
                checked={writes}
                disabled={disabled || (!canWrite && !writes)}
                onCheckedChange={(checked) => onUpdate(at, { bindingType: checked ? 'TWO_WAY' : 'READ' })}
                aria-label={t('designer.binding.writeBackFor', { property: label })}
                className="scale-75"
              />
              {t('designer.binding.writeBack')}
            </Label>
          )}
          {writes && binding && !isBindingWritable(binding) && (
            <p className="text-3xs leading-snug text-warning">{t('designer.binding.writeWithRules')}</p>
          )}
        </div>
      )}
      {unused && <p className="ml-[5.375rem] text-3xs text-warning">{t('designer.binding.unusedBinding')}</p>}
    </li>
  )
})
