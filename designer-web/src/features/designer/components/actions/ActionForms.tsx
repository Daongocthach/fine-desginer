import { useTranslation } from 'react-i18next'
import { Plus, X } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { toast } from '@/common/components/ui/sonner'
import type { WidgetAction } from '@/features/widgets/types'
import {
  BIT_WRITE_MODES,
  isBitWriteMode,
  MAX_WRITE_BIT,
  type WriteTagActionConfig,
  type WriteTagMode,
} from '@/features/widgets/utils/widget-actions.utils'
import { NumberInput } from '@/common/components/ui/number-input'
import { parseLiteral } from '../../utils/event-actions-editor.utils'
import type { TagOption } from '../../utils/tag-picker.utils'
import { InspectorToggle } from '../InspectorSection'
import { TagPicker } from '../TagPicker'
import { copyText } from '@/features/settings/utils/clipboard'
import { cn } from '@/utils/cn'
import { InspectorIconButton } from '../inspector/InspectorButtons'

/** A number, or undefined (no limit) for empty or invalid text. */
function parseOptionalNumber(text: string): number | undefined {
  const trimmed = text.trim()
  const numeric = Number(trimmed)
  return trimmed !== '' && Number.isFinite(numeric) ? numeric : undefined
}

export function TargetSelect({
  label,
  placeholder,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string
  placeholder: string
  value?: string | null
  options: ReadonlyArray<{ id: string; name: string; disabled?: boolean }>
  disabled?: boolean
  onChange: (id: string) => void
}) {
  return (
    <Select value={value ?? ''} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger label={label} className="h-8 text-xs">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="text-xs">
        {options.map((option) => (
          <SelectItem key={option.id} value={option.id} disabled={option.disabled}>
            {option.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function WriteTagActionForm({
  action,
  writableTags,
  onChange,
}: {
  action: WidgetAction
  writableTags: readonly TagOption[]
  onChange: (action: WidgetAction) => void
}) {
  const { t } = useTranslation()
  const config = (action.config ?? {}) as WriteTagActionConfig
  const update = (patch: { target?: string | null; config?: WriteTagActionConfig }) =>
    onChange({
      ...action,
      target: patch.target === undefined ? action.target : patch.target,
      config: { ...(action.config ?? {}), ...patch.config } as WidgetAction['config'],
    })
  return (
    <div className="space-y-2">
      <TagPicker
        tags={writableTags}
        flagMissing={false}
        value={action.target ?? undefined}
        onChange={(tagId) => update({ target: tagId })}
        onClear={() => update({ target: null })}
        label={t('designer.actionsPanel.writeTarget')}
      />
      <Select
        value={config.mode ?? 'set'}
        onValueChange={(mode) =>
          update({
            // Limits only apply to increments; hidden limits must not reject other writes on the server.
            config: {
              mode: mode as WriteTagMode,
              ...(mode === 'increment' ? {} : { min: undefined, max: undefined }),
              // Bit modes write the chosen bit of the current value; they need no value.
              ...(isBitWriteMode(mode) ? { bit: typeof config.bit === 'number' ? config.bit : 0 } : { bit: undefined }),
            },
          })
        }
      >
        <SelectTrigger label={t('designer.actionsPanel.writeMode')} className="h-8 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="text-xs">
          <SelectItem value="set">{t('designer.actionsPanel.writeModeSet')}</SelectItem>
          <SelectItem value="toggle">{t('designer.actionsPanel.writeModeToggle')}</SelectItem>
          <SelectItem value="increment">{t('designer.actionsPanel.writeModeIncrement')}</SelectItem>
          {BIT_WRITE_MODES.map((mode) => (
            <SelectItem key={mode} value={mode}>
              {t(`designer.actionsPanel.writeModeBit.${mode}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {isBitWriteMode(config.mode) && (
        <NumberInput
          label={t('designer.actionsPanel.writeBit')}
          value={typeof config.bit === 'number' ? config.bit : 0}
          min={0}
          max={MAX_WRITE_BIT}
          step={1}
          onValueChange={(bit) => update({ config: { bit: Math.min(MAX_WRITE_BIT, Math.max(0, Math.round(bit))) } })}
          className="h-8 text-xs"
        />
      )}
      {(config.mode ?? 'set') !== 'toggle' && !isBitWriteMode(config.mode) && (
        <Input
          key={`${action.target}:${config.mode}`}
          label={
            config.mode === 'increment' ? t('designer.actionsPanel.writeStep') : t('designer.actionsPanel.writeValue')
          }
          defaultValue={config.value === undefined ? '' : String(config.value)}
          onBlur={(event) => update({ config: { value: parseLiteral(event.target.value) } })}
          className="h-8 text-xs"
        />
      )}
      {config.mode === 'increment' && (
        <div className="grid grid-cols-2 gap-2">
          {(['min', 'max'] as const).map((key) => (
            <Input
              key={`${action.target}:${key}:${String(config[key] ?? '')}`}
              label={key === 'min' ? t('designer.actionsPanel.writeMin') : t('designer.actionsPanel.writeMax')}
              inputMode="decimal"
              defaultValue={config[key] === undefined ? '' : String(config[key])}
              onBlur={(event) => update({ config: { [key]: parseOptionalNumber(event.target.value) } })}
              className="h-8 text-xs"
            />
          ))}
        </div>
      )}
      <InspectorToggle
        label={t('designer.actionsPanel.writeConfirm')}
        value={config.confirm === true}
        onChange={(confirm) => update({ config: { confirm } })}
      />
      {config.confirm === true && (
        <Input
          key={`${action.target}:confirmMessage`}
          label={t('designer.actionsPanel.writeConfirmMessage')}
          defaultValue={config.confirmMessage ?? ''}
          onBlur={(event) => update({ config: { confirmMessage: event.target.value.trim() || undefined } })}
          className="h-8 text-xs"
        />
      )}
      {writableTags.length === 0 && (
        <p className="text-2xs text-muted-foreground">{t('designer.actionsPanel.noWritableTags')}</p>
      )}
    </div>
  )
}

/**
 * Tags chosen with a picker, shown as removable chips; clicking a chip copies
 * the tag id (scripts name tags by id). `compact`: the label sits on the left
 * of the row (with `hint` as its tooltip) and "+ Add" on the right.
 */
export function TagListField({
  label,
  hint,
  tags,
  value,
  onChange,
  compact = false,
}: {
  label: string
  hint?: string
  tags: readonly TagOption[]
  value: readonly string[]
  onChange: (ids: string[]) => void
  compact?: boolean
}) {
  const { t } = useTranslation()
  const names = new Map(tags.map((tag) => [tag.id, tag.name]))
  const copyId = async (id: string) => {
    const name = names.get(id) ?? id
    if (await copyText(id)) toast.success(t('scripts.actions.tagIdCopied', { name }))
    else toast.error(t('variables.copyFailed'))
  }
  const picker = (
    <TagPicker
      tags={tags.filter((tag) => !value.includes(tag.id))}
      onChange={(tagId) => onChange([...value, tagId])}
      ariaLabel={t('scripts.actions.addTag', { label })}
      className={compact ? 'ml-auto' : undefined}
      trigger={
        compact ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label={t('scripts.actions.addTag', { label })}
            className="h-6 gap-1 px-1.5 text-2xs font-normal text-primary hover:bg-primary/10 hover:text-primary"
          >
            <Plus size={11} aria-hidden="true" />
            {t('scripts.actions.addArg')}
          </Button>
        ) : (
          <InspectorIconButton type="button" aria-label={t('scripts.actions.addTag', { label })}>
            <Plus size={13} />
          </InspectorIconButton>
        )
      }
    />
  )
  const labelText = compact ? (
    hint ? (
      <SimpleTooltip content={hint}>
        <span className="w-14 shrink-0 cursor-help text-2xs text-muted-foreground">{label}</span>
      </SimpleTooltip>
    ) : (
      <span className="w-14 shrink-0 text-2xs text-muted-foreground">{label}</span>
    )
  ) : (
    <Label className="text-xs">{label}</Label>
  )
  const chips = value.length > 0 && (
    <ul className={cn('flex flex-wrap gap-1', compact && 'pl-[3.875rem]')} aria-label={label}>
      {value.map((id) => {
        const name = names.get(id) ?? id
        return (
          <li
            key={id}
            className="flex h-6 items-center gap-0.5 rounded-md bg-muted pr-0.5 pl-2 font-mono text-2xs text-foreground"
          >
            <SimpleTooltip content={t('scripts.actions.copyTagId', { name })}>
              <Button
                type="button"
                variant="ghost"
                aria-label={t('scripts.actions.copyTagId', { name })}
                onClick={() => void copyId(id)}
                className="h-auto max-w-36 cursor-copy justify-start truncate rounded-none p-0 font-mono text-2xs font-normal hover:bg-transparent hover:text-primary active:scale-100"
              >
                {name}
              </Button>
            </SimpleTooltip>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="size-5 text-muted-foreground hover:text-destructive"
              aria-label={t('scripts.actions.removeTag', { name })}
              onClick={() => onChange(value.filter((item) => item !== id))}
            >
              <X size={10} />
            </Button>
          </li>
        )
      })}
    </ul>
  )
  if (compact)
    return (
      <div className="space-y-1">
        <div className="flex min-w-0 items-center gap-1.5">
          {labelText}
          {value.length === 0 && <span className="text-2xs text-muted-foreground/70">{t('scripts.actions.none')}</span>}
          {picker}
        </div>
        {chips}
      </div>
    )
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        {labelText}
        {picker}
      </div>
      {chips || (hint && <p className="text-2xs text-muted-foreground">{hint}</p>)}
    </div>
  )
}
