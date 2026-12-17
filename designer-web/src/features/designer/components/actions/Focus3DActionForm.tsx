import { Check, ChevronsUpDown } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/common/components/ui/command'
import { Input } from '@/common/components/ui/input'
import { NumberInput } from '@/common/components/ui/number-input'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { matchesSearch } from '@/features/settings/utils/search.utils'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type { Model3DPart, WidgetAction } from '@/features/widgets/types'
import {
  DEFAULT_FOCUS_3D_DISTANCE,
  DEFAULT_FOCUS_3D_DURATION_MS,
  MAX_FOCUS_3D_DISTANCE,
  MAX_FOCUS_3D_DURATION_MS,
  MAX_FOCUS_3D_PART_KEY_LENGTH,
  MIN_FOCUS_3D_DISTANCE,
  MIN_FOCUS_3D_DURATION_MS,
} from '@/features/widgets/utils/event-actions.utils'
import { objectSelectionKey } from '@/features/widgets/utils/model-3d-objects.utils'
import { cn } from '@/utils/cn'
import type { Model3DTargetOption } from './event-action-meta.utils'

const MAX_PART_RESULTS = 50

interface FlatPartOption {
  key: string
  name: string
}

function flattenModelParts(
  tree: readonly Model3DPart[] | undefined,
  partNames: Record<string, string>,
  objects: ReadonlyArray<{ id: string; name: string }>,
): FlatPartOption[] {
  const result: FlatPartOption[] = []
  const walk = (list: readonly Model3DPart[]) => {
    for (const part of list) {
      result.push({ key: part.key, name: partNames[part.key] || part.name })
      walk(part.children)
    }
  }
  if (tree?.length) walk(tree)
  for (const obj of objects) result.push({ key: objectSelectionKey(obj.id), name: obj.name })
  return result
}

function configOf(action: WidgetAction): Record<string, unknown> {
  return (action.config ?? {}) as Record<string, unknown>
}

function patchConfig(action: WidgetAction, patch: Record<string, unknown>): WidgetAction {
  const next = { ...configOf(action), ...patch }
  for (const [key, value] of Object.entries(patch)) if (value === undefined) delete next[key]
  return { ...action, config: next as WidgetAction['config'] }
}

interface Focus3DActionFormProps {
  event: string
  action: WidgetAction
  model3DWidgets: readonly Model3DTargetOption[]
  disabled?: boolean
  onChange: (action: WidgetAction) => void
}

/**
 * FOCUS_3D inspector form: target MODEL_3D widget, overview (home) vs part/object
 * picker (searchable part tree + custom node name input), distance and duration.
 */
export function Focus3DActionForm({
  event,
  action,
  model3DWidgets,
  disabled,
  onChange,
}: Focus3DActionFormProps) {
  const { t } = useTranslation()
  const config = configOf(action)
  const targetId = action.target ?? ''
  const targetWidget = model3DWidgets.find((item) => item.id === targetId)
  const missingTarget = targetId !== '' && !targetWidget
  const mode = config.view === 'home' ? 'home' : 'part'
  const partKey = typeof config.partKey === 'string' ? config.partKey : ''
  const distance =
    typeof config.distance === 'number' && Number.isFinite(config.distance)
      ? config.distance
      : DEFAULT_FOCUS_3D_DISTANCE
  const duration =
    typeof config.duration === 'number' && Number.isFinite(config.duration)
      ? config.duration
      : DEFAULT_FOCUS_3D_DURATION_MS
  const isPartClick = event === 'PART_CLICK'
  const tree = useModel3DEditorStore((state) => (targetId ? state.trees[targetId] : undefined))
  const partOptions = useMemo(
    () =>
      targetWidget ? flattenModelParts(tree, targetWidget.partNames, targetWidget.objects) : [],
    [targetWidget, tree],
  )

  const handleModeChange = (nextMode: string) => {
    if (nextMode === 'home') {
      onChange(
        patchConfig(action, {
          view: 'home',
          distance: undefined,
          // Keep PART_CLICK's clicked partKey so the chain stays bound to that part.
          ...(isPartClick ? {} : { partKey: undefined }),
        }),
      )
      return
    }
    onChange(patchConfig(action, { view: undefined }))
  }

  return (
    <div className="space-y-2">
      <Select
        value={targetId}
        onValueChange={(nextTarget) => onChange({ ...action, target: nextTarget })}
        disabled={disabled}
      >
        <SelectTrigger label={t('scripts.actions.focus3dWidget')} className="h-8 text-xs">
          <SelectValue placeholder={t('scripts.actions.selectFocus3dWidget')} />
        </SelectTrigger>
        <SelectContent className="text-xs">
          {missingTarget && (
            <SelectItem value={targetId} disabled>
              {t('scripts.actions.focus3dWidgetMissing')}
            </SelectItem>
          )}
          {model3DWidgets.map((widget) => (
            <SelectItem key={widget.id} value={widget.id}>
              {widget.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {model3DWidgets.length === 0 && (
        <p className="text-2xs text-muted-foreground">{t('scripts.actions.noModel3DWidgets')}</p>
      )}

      <Select value={mode} onValueChange={handleModeChange} disabled={disabled}>
        <SelectTrigger label={t('scripts.actions.focus3dTarget')} className="h-8 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="text-xs">
          <SelectItem value="home">{t('scripts.actions.focus3dModeHome')}</SelectItem>
          <SelectItem value="part">{t('scripts.actions.focus3dModePart')}</SelectItem>
        </SelectContent>
      </Select>

      {mode === 'part' &&
        (isPartClick ? (
          <p className="text-2xs text-muted-foreground">
            {t('scripts.actions.focus3dClickedPart', {
              part: partOptions.find((item) => item.key === partKey)?.name || partKey || '-',
            })}
          </p>
        ) : (
          <div className="space-y-1.5">
            {partOptions.length > 0 && (
              <Focus3DPartPicker
                options={partOptions}
                value={partKey}
                disabled={disabled}
                onChange={(nextKey) => onChange(patchConfig(action, { partKey: nextKey, view: undefined }))}
              />
            )}
            <Input
              key={`${action.id ?? ''}:${targetId}:${partKey}`}
              label={t('scripts.actions.focus3dPart')}
              placeholder={t('scripts.actions.focus3dPartPlaceholder')}
              defaultValue={partKey}
              maxLength={MAX_FOCUS_3D_PART_KEY_LENGTH}
              disabled={disabled}
              onBlur={(e) => {
                const trimmed = e.target.value.trim()
                if (trimmed !== partKey) onChange(patchConfig(action, { partKey: trimmed || undefined, view: undefined }))
              }}
              className="h-8 text-xs"
            />
          </div>
        ))}

      <div className={cn('grid gap-2', mode === 'part' ? 'grid-cols-2' : 'grid-cols-1')}>
        {mode === 'part' && (
          <NumberInput
            label={t('scripts.actions.focus3dDistance')}
            value={distance}
            min={MIN_FOCUS_3D_DISTANCE}
            max={MAX_FOCUS_3D_DISTANCE}
            step={0.1}
            disabled={disabled}
            onValueChange={(value) => {
              const clamped = Math.min(MAX_FOCUS_3D_DISTANCE, Math.max(MIN_FOCUS_3D_DISTANCE, Number(value.toFixed(2))))
              onChange(patchConfig(action, { distance: clamped }))
            }}
            className="h-8 text-xs"
          />
        )}
        <NumberInput
          label={t('scripts.actions.focus3dDuration')}
          value={duration}
          min={MIN_FOCUS_3D_DURATION_MS}
          max={MAX_FOCUS_3D_DURATION_MS}
          step={100}
          disabled={disabled}
          onValueChange={(value) => {
            const clamped = Math.min(MAX_FOCUS_3D_DURATION_MS, Math.max(MIN_FOCUS_3D_DURATION_MS, Math.round(value)))
            onChange(patchConfig(action, { duration: clamped }))
          }}
          className="h-8 text-xs"
        />
      </div>
    </div>
  )
}

function Focus3DPartPicker({
  options,
  value,
  disabled,
  onChange,
}: {
  options: readonly FlatPartOption[]
  value: string
  disabled?: boolean
  onChange: (key: string) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const { items, total } = useMemo(() => {
    if (!open) return { items: [] as FlatPartOption[], total: 0 }
    const found: FlatPartOption[] = []
    let count = 0
    for (const part of options) {
      if (!matchesSearch(deferredQuery, part.name, part.key)) continue
      count += 1
      if (found.length < MAX_PART_RESULTS) found.push(part)
    }
    return { items: found, total: count }
  }, [deferredQuery, open, options])
  const current = options.find((item) => item.key === value)
  const pick = (key: string) => {
    onChange(key)
    setOpen(false)
    setQuery('')
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={t('scripts.actions.focus3dPickPart')}
          className="h-8 w-full min-w-0 justify-between px-2.5 text-xs font-normal"
        >
          <span className="truncate">
            {current ? `${current.name} · ${current.key}` : value || t('scripts.actions.focus3dPickPart')}
          </span>
          <ChevronsUpDown size={12} className="shrink-0 opacity-60" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="end">
        <Command shouldFilter={false} loop label={t('scripts.actions.focus3dPickPart')}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={t('scripts.actions.focus3dSearchPart')}
            className="text-xs"
          />
          <CommandList>
            <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">
              {t('scripts.actions.focus3dNoParts')}
            </CommandEmpty>
            {items.map((part) => (
              <CommandItem key={part.key} value={part.key} onSelect={() => pick(part.key)} className="text-xs">
                <Check size={12} className={cn('shrink-0', value === part.key ? 'opacity-100' : 'opacity-0')} />
                <span className="truncate">{part.name}</span>
                <span className="ml-auto shrink-0 font-mono text-3xs text-muted-foreground">{part.key}</span>
              </CommandItem>
            ))}
          </CommandList>
          {total > items.length && (
            <p className="border-t border-border px-3 py-1.5 text-3xs text-muted-foreground">
              {t('designer.model3d.joint.parentMore', { count: total - items.length })}
            </p>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  )
}
