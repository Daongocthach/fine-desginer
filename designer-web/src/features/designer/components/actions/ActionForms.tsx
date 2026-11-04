import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Code2, Copy, Plus, Trash2, X } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { toast } from '@/common/components/ui/sonner'
import type { CodeAsset } from '@/features/project-code/types'
import { parseScriptExports } from '@/features/project-code/utils/script-exports'
import type { WidgetAction } from '@/features/widgets/types'
import type { RunScriptConfig } from '@/features/widgets/utils/event-actions.utils'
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
      <p className="text-2xs text-muted-foreground">{t('designer.actionsPanel.writeHint')}</p>
    </div>
  )
}

/** Tags chosen with a picker, shown as removable chips. */
export function TagListField({
  label,
  hint,
  tags,
  value,
  onChange,
}: {
  label: string
  hint?: string
  tags: readonly TagOption[]
  value: readonly string[]
  onChange: (ids: string[]) => void
}) {
  const { t } = useTranslation()
  const names = new Map(tags.map((tag) => [tag.id, tag.name]))
  // Scripts name tags by id: copy it for `ctx.readTag` / `ctx.writeTag`.
  const copyId = async (id: string) => {
    const name = names.get(id) ?? id
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(id)
      toast.success(t('scripts.actions.tagIdCopied', { name }))
    } catch {
      toast.error(t('variables.copyFailed'))
    }
  }
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs">{label}</Label>
        <TagPicker
          tags={tags.filter((tag) => !value.includes(tag.id))}
          onChange={(tagId) => onChange([...value, tagId])}
          ariaLabel={t('scripts.actions.addTag', { label })}
          trigger={
            <Button type="button" variant="ghost" size="icon-xs" aria-label={t('scripts.actions.addTag', { label })}>
              <Plus size={13} />
            </Button>
          }
        />
      </div>
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1" aria-label={label}>
          {value.map((id) => (
            <li key={id}>
              <Badge variant="outline" size="sm" className="gap-1 font-mono text-3xs">
                {names.get(id) ?? id}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="h-4 w-4"
                  aria-label={t('scripts.actions.copyTagId', { name: names.get(id) ?? id })}
                  onClick={() => void copyId(id)}
                >
                  <Copy size={10} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="h-4 w-4"
                  aria-label={t('scripts.actions.removeTag', { name: names.get(id) ?? id })}
                  onClick={() => onChange(value.filter((item) => item !== id))}
                >
                  <X size={10} />
                </Button>
              </Badge>
            </li>
          ))}
        </ul>
      ) : (
        hint && <p className="text-2xs text-muted-foreground">{hint}</p>
      )}
    </div>
  )
}

/** RUN_SCRIPT: script file, exported function, arguments and the tags it reads/writes. */
export function RunScriptActionForm({
  action,
  scripts,
  tags,
  writableTags,
  onChange,
  onOpenCode,
}: {
  action: WidgetAction
  scripts: readonly CodeAsset[]
  tags: readonly TagOption[]
  writableTags: readonly TagOption[]
  onChange: (action: WidgetAction) => void
  onOpenCode?: (assetId?: string) => void
}) {
  const { t } = useTranslation()
  const config = (action.config ?? {}) as Partial<RunScriptConfig> & Record<string, unknown>
  const script = scripts.find((item) => item.id === config.assetId)
  const analysis = useMemo(() => (script ? parseScriptExports(script.source) : undefined), [script])
  const functions = analysis?.functions ?? []
  const functionMissing = Boolean(script && config.function && !functions.some((fn) => fn.name === config.function))
  const update = (patch: Record<string, unknown>) => {
    const next = { ...config, ...patch }
    for (const [key, value] of Object.entries(patch)) if (value === undefined) delete next[key]
    onChange({ ...action, target: null, config: next })
  }
  const args = Object.entries(config.args ?? {})
  const [draftKey, setDraftKey] = useState('')
  return (
    <div className="space-y-2">
      <div className="flex items-end gap-1.5">
        <div className="min-w-0 flex-1">
          <Select
            value={config.assetId || undefined}
            onValueChange={(assetId) => {
              const source = scripts.find((item) => item.id === assetId)?.source ?? ''
              const first = parseScriptExports(source).functions[0]?.name ?? ''
              update({ assetId, function: first })
            }}
          >
            <SelectTrigger
              label={t('scripts.actions.scriptFile')}
              error={config.assetId && !script ? t('scripts.actions.scriptMissing') : undefined}
              className="h-8 text-xs"
            >
              <SelectValue placeholder={t('scripts.actions.selectScript')} />
            </SelectTrigger>
            <SelectContent className="text-xs">
              {config.assetId && !script && (
                <SelectItem value={config.assetId}>{t('scripts.actions.scriptMissingOption')}</SelectItem>
              )}
              {scripts.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  <span className="font-mono">{item.name}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <SimpleTooltip content={t('scripts.actions.openCode')}>
          <span className="inline-flex">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={!onOpenCode}
              aria-label={t('scripts.actions.openCode')}
              onClick={() => onOpenCode?.(script?.id)}
            >
              <Code2 size={14} />
            </Button>
          </span>
        </SimpleTooltip>
      </div>
      {scripts.length === 0 && <p className="text-2xs text-muted-foreground">{t('scripts.actions.noScripts')}</p>}
      {analysis?.syntaxError && (
        <p role="alert" className="text-2xs text-destructive">
          {t('scripts.actions.syntaxError', { line: analysis.syntaxError.line, message: analysis.syntaxError.message })}
        </p>
      )}
      {script && (
        <Select value={config.function || undefined} onValueChange={(fn) => update({ function: fn })}>
          <SelectTrigger
            label={t('scripts.actions.function')}
            error={functionMissing ? t('scripts.actions.functionMissing', { name: config.function }) : undefined}
            className="h-8 font-mono text-xs"
          >
            <SelectValue placeholder={t('scripts.actions.selectFunction')} />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {functionMissing && config.function && (
              <SelectItem value={config.function}>
                {t('scripts.actions.functionMissingOption', { name: config.function })}
              </SelectItem>
            )}
            {functions.map((fn) => (
              <SelectItem key={fn.name} value={fn.name}>
                <span className="font-mono">
                  {fn.async ? 'async ' : ''}
                  {fn.name}({fn.params.join(', ')})
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <fieldset className="space-y-1.5">
        <legend className="text-xs font-medium">{t('scripts.actions.args')}</legend>
        {args.map(([key, value]) => (
          <div key={key} className="flex items-end gap-1.5">
            <Input label={t('scripts.actions.argKey')} value={key} readOnly className="h-8 font-mono text-xs" />
            <Input
              key={`${key}:${JSON.stringify(value)}`}
              label={t('scripts.actions.argValue')}
              defaultValue={typeof value === 'string' ? value : JSON.stringify(value)}
              onBlur={(event) => update({ args: { ...config.args, [key]: parseLiteral(event.target.value) } })}
              className="h-8 font-mono text-xs"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t('scripts.actions.removeArg', { key })}
              onClick={() => {
                const next = { ...config.args }
                delete next[key]
                update({ args: Object.keys(next).length ? next : undefined })
              }}
            >
              <Trash2 size={13} />
            </Button>
          </div>
        ))}
        <div className="flex items-end gap-1.5">
          <Input
            label={t('scripts.actions.newArg')}
            value={draftKey}
            placeholder="setpoint"
            onChange={(event) => setDraftKey(event.target.value)}
            className="h-8 font-mono text-xs"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!/^[A-Za-z_$][\w$]{0,59}$/.test(draftKey.trim()) || draftKey.trim() in (config.args ?? {})}
            onClick={() => {
              update({ args: { ...config.args, [draftKey.trim()]: '' } })
              setDraftKey('')
            }}
          >
            <Plus size={13} />
            {t('scripts.actions.addArg')}
          </Button>
        </div>
      </fieldset>
      <TagListField
        label={t('scripts.actions.readTags')}
        hint={t('scripts.actions.readTagsHint')}
        tags={tags}
        value={config.readTagIds ?? []}
        onChange={(ids) => update({ readTagIds: ids.length ? ids : undefined })}
      />
      <TagListField
        label={t('scripts.actions.writeTags')}
        hint={t('scripts.actions.writeTagsHint')}
        tags={writableTags}
        value={config.writeTagIds ?? []}
        onChange={(ids) => update({ writeTagIds: ids.length ? ids : undefined })}
      />
    </div>
  )
}
