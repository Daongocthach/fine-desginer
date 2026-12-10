import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Code2, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { CodeAsset } from '@/features/project-code/types'
import { parseScriptExports } from '@/features/project-code/utils/script-exports'
import type { WidgetAction } from '@/features/widgets/types'
import type { RunScriptConfig } from '@/features/widgets/utils/event-actions.utils'
import { cn } from '@/utils/cn'
import { parseLiteral } from '../../utils/event-actions-editor.utils'
import type { TagOption } from '../../utils/tag-picker.utils'
import { InspectorIconButton } from '../inspector/InspectorButtons'
import { TagListField } from './ActionForms'

const ARG_NAME = /^[A-Za-z_$][\w$]{0,59}$/
const LABEL = 'w-14 shrink-0 text-2xs text-muted-foreground'

/** One line: a short label on the left, the control on the right. */
function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      {hint ? (
        <SimpleTooltip content={hint}>
          <span className={cn(LABEL, 'cursor-help')}>{label}</span>
        </SimpleTooltip>
      ) : (
        <span className={LABEL}>{label}</span>
      )}
      <div className="flex min-w-0 flex-1 items-center gap-1">{children}</div>
    </div>
  )
}

/** "+ Add" text button at the end of a row. */
function AddLink({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      disabled={disabled}
      onClick={onClick}
      className="ml-auto h-6 gap-1 px-1.5 text-2xs font-normal text-primary hover:bg-primary/10 hover:text-primary"
    >
      <Plus size={11} aria-hidden="true" />
      {label}
    </Button>
  )
}

/**
 * RUN_SCRIPT: script file and exported function on one line each, then the
 * arguments (`name = value`, added in place) and the tags the script reads and
 * may write.
 */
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
  const [draftKey, setDraftKey] = useState<string | null>(null)
  const draftValid = draftKey !== null && ARG_NAME.test(draftKey.trim()) && !(draftKey.trim() in (config.args ?? {}))
  const commitDraft = () => {
    if (draftValid && draftKey !== null) update({ args: { ...config.args, [draftKey.trim()]: '' } })
    setDraftKey(null)
  }

  return (
    <div className="space-y-2">
      <Row label={t('scripts.actions.scriptShort')}>
        <Select
          value={config.assetId || undefined}
          onValueChange={(assetId) => {
            const source = scripts.find((item) => item.id === assetId)?.source ?? ''
            const first = parseScriptExports(source).functions[0]?.name ?? ''
            update({ assetId, function: first })
          }}
        >
          <SelectTrigger
            aria-label={t('scripts.actions.scriptFile')}
            aria-invalid={Boolean(config.assetId && !script)}
            className={cn('h-7 min-w-0 flex-1 font-mono text-xs', config.assetId && !script && 'border-destructive')}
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
        <SimpleTooltip content={t('scripts.actions.openCode')}>
          <span className="inline-flex">
            <InspectorIconButton
              type="button"
              disabled={!onOpenCode}
              aria-label={t('scripts.actions.openCode')}
              onClick={() => onOpenCode?.(script?.id)}
              className="size-7"
            >
              <Code2 size={14} />
            </InspectorIconButton>
          </span>
        </SimpleTooltip>
      </Row>
      {config.assetId && !script && (
        <p className="pl-[3.875rem] text-2xs text-destructive">{t('scripts.actions.scriptMissing')}</p>
      )}
      {scripts.length === 0 && (
        <p className="pl-[3.875rem] text-2xs text-muted-foreground">{t('scripts.actions.noScripts')}</p>
      )}
      {analysis?.syntaxError && (
        <p role="alert" className="pl-[3.875rem] text-2xs text-destructive">
          {t('scripts.actions.syntaxError', { line: analysis.syntaxError.line, message: analysis.syntaxError.message })}
        </p>
      )}

      {script && (
        <Row label={t('scripts.actions.function')}>
          <Select value={config.function || undefined} onValueChange={(fn) => update({ function: fn })}>
            <SelectTrigger
              aria-label={t('scripts.actions.function')}
              aria-invalid={functionMissing}
              className={cn('h-7 min-w-0 flex-1 font-mono text-xs', functionMissing && 'border-destructive')}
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
                  <span className="font-mono">{fn.name}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
      )}
      {functionMissing && (
        <p className="pl-[3.875rem] text-2xs text-destructive">
          {t('scripts.actions.functionMissing', { name: config.function })}
        </p>
      )}

      <div className="space-y-1">
        <Row label={t('scripts.actions.argsShort')} hint={t('scripts.actions.argsHint')}>
          {args.length === 0 && draftKey === null && (
            <span className="text-2xs text-muted-foreground/70">{t('scripts.actions.none')}</span>
          )}
          <AddLink label={t('scripts.actions.addArg')} onClick={() => setDraftKey('')} disabled={draftKey !== null} />
        </Row>
        {(args.length > 0 || draftKey !== null) && (
          <ul className="space-y-1 pl-[3.875rem]" aria-label={t('scripts.actions.args')}>
            {args.map(([key, value]) => (
              <li key={key} className="group flex items-center gap-1">
                <span className="max-w-[40%] shrink-0 truncate font-mono text-xs text-foreground">{key}</span>
                <span className="text-2xs text-muted-foreground">=</span>
                <Input
                  key={`${key}:${JSON.stringify(value)}`}
                  aria-label={t('scripts.actions.argValueOf', { key })}
                  defaultValue={typeof value === 'string' ? value : JSON.stringify(value)}
                  placeholder={t('scripts.actions.argValue')}
                  onBlur={(event) => update({ args: { ...config.args, [key]: parseLiteral(event.target.value) } })}
                  onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
                  className="h-7 min-w-0 flex-1 rounded-md px-2 font-mono text-xs"
                />
                <InspectorIconButton
                  tone="danger"
                  type="button"
                  aria-label={t('scripts.actions.removeArg', { key })}
                  onClick={() => {
                    const next = { ...config.args }
                    delete next[key]
                    update({ args: Object.keys(next).length ? next : undefined })
                  }}
                  className="opacity-50 group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <Trash2 size={12} />
                </InspectorIconButton>
              </li>
            ))}
            {draftKey !== null && (
              <li>
                <Input
                  autoFocus
                  aria-label={t('scripts.actions.newArg')}
                  value={draftKey}
                  placeholder={t('scripts.actions.argNamePlaceholder')}
                  aria-invalid={draftKey.trim() !== '' && !draftValid}
                  onChange={(event) => setDraftKey(event.target.value)}
                  onBlur={commitDraft}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') commitDraft()
                    if (event.key === 'Escape') setDraftKey(null)
                  }}
                  className="h-7 rounded-md px-2 font-mono text-xs"
                />
              </li>
            )}
          </ul>
        )}
      </div>

      <TagListField
        compact
        label={t('scripts.actions.readTagsShort')}
        hint={t('scripts.actions.readTagsHint2')}
        tags={tags}
        value={config.readTagIds ?? []}
        onChange={(ids) => update({ readTagIds: ids.length ? ids : undefined })}
      />
      <TagListField
        compact
        label={t('scripts.actions.writeTagsShort')}
        hint={t('scripts.actions.writeTagsHint')}
        tags={writableTags}
        value={config.writeTagIds ?? []}
        onChange={(ids) => update({ writeTagIds: ids.length ? ids : undefined })}
      />
    </div>
  )
}
