import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, X } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { Textarea } from '@/common/components/ui/textarea'
import { useProjectTags } from '@/features/tags/hooks'
import type { DesignerWidget, WidgetBinding } from '@/features/widgets/types'
import {
  BINDING_RULE_OPERATORS,
  tagBelongsToProject,
  type BindingRuleOperator,
} from '@/features/widgets/utils/binding-values.utils'
import {
  MAX_CONDITION_ROWS,
  conditionFormula,
  conditionProblem,
  conditionVariable,
  readAnimationCondition,
  withAnimationCondition,
  type AnimationCondition,
  type ConditionJoin,
  type ConditionRow,
} from '@/features/widgets/utils/flow-condition.utils'
import { cn } from '@/utils/cn'
import { TAG_TOKEN_CLASS_NAME } from '../../constants/inspector.constants'
import { TagPicker as ProjectTagPicker } from '../TagPicker'
import { TagSearchCommand } from '../text-template/TagSearchCommand'
import { CompactSelect, InspectorHint, SegmentedControl, ToggleControl } from './InspectorControls'

interface AnimationConditionEditorProps {
  widget: DesignerWidget
  /** Property the condition drives, e.g. `flowing`. */
  property: string
  projectId?: string
  onBindingsChange: (bindings: WidgetBinding[]) => void
}

const EMPTY_ROW: ConditionRow = { tagId: '', op: '==', value: '1' }

/**
 * Condition builder of an animation: rows "tag – comparison – value" joined by AND / OR, or a
 * free formula over the same tags. Saved as the binding of `property` (see flow-condition.utils),
 * so it is evaluated everywhere bindings are.
 */
export function AnimationConditionEditor({
  widget,
  property,
  projectId,
  onBindingsChange,
}: AnimationConditionEditorProps) {
  const { t } = useTranslation()
  const query = useProjectTags(projectId)
  const tags = useMemo(
    () => (query.data ?? []).filter((tag) => tagBelongsToProject(tag, projectId)),
    [projectId, query.data],
  )
  // Draft: rows without a tag yet stay in the editor but are not saved.
  const [draft, setDraft] = useState<AnimationCondition>(
    () => readAnimationCondition(widget, property) ?? { join: 'and', rows: [{ ...EMPTY_ROW }] },
  )
  const [customFormula, setCustomFormula] = useState(Boolean(draft.formula))

  const commit = (next: AnimationCondition) => {
    setDraft(next)
    onBindingsChange(withAnimationCondition(widget, property, next))
  }
  const updateRow = (index: number, patch: Partial<ConditionRow>, save = true) => {
    const next = { ...draft, rows: draft.rows.map((row, i) => (i === index ? { ...row, ...patch } : row)) }
    if (save) commit(next)
    else setDraft(next)
  }
  const tagName = (id: string) => tags.find((tag) => tag.id === id)?.name ?? id
  const problem = conditionProblem(draft)
  const operatorOptions = BINDING_RULE_OPERATORS.map((op) => ({
    value: op,
    label: t(`designer.properties.condition.operators.${operatorKey(op)}`),
  }))

  return (
    <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-2">
      {!customFormula && (
        <SegmentedControl<ConditionJoin>
          label={t('designer.properties.condition.join')}
          value={draft.join}
          options={[
            { value: 'and', label: t('designer.properties.condition.all') },
            { value: 'or', label: t('designer.properties.condition.any') },
          ]}
          onChange={(join) => commit({ ...draft, join })}
        />
      )}
      {draft.rows.map((row, index) => (
        <div key={index} className="flex items-center gap-1">
          {customFormula && (
            <span className="w-11 shrink-0 font-mono text-[10px] text-muted-foreground">
              {conditionVariable(index)}
            </span>
          )}
          <TagPicker
            projectId={projectId}
            label={t('designer.properties.condition.tag', { index: index + 1 })}
            tagId={row.tagId}
            tagName={row.tagId ? tagName(row.tagId) : undefined}
            tags={tags}
            loading={query.isLoading}
            error={query.error ? t('designer.textTemplate.loadTagsError') : null}
            onRetry={() => void query.refetch()}
            onSelect={(tagId) => updateRow(index, { tagId })}
          />
          {!customFormula && (
            <>
              <CompactSelect<BindingRuleOperator>
                label={t('designer.properties.condition.operator')}
                value={row.op}
                options={operatorOptions}
                onChange={(op) => updateRow(index, { op })}
                className="h-7 w-14 shrink-0 px-1.5"
              />
              <Input
                aria-label={t('designer.properties.condition.value')}
                value={row.value}
                onChange={(event) => updateRow(index, { value: event.target.value }, false)}
                onBlur={() => commit(draft)}
                className="h-7 w-16 shrink-0 rounded-lg px-2 font-mono text-xs"
              />
            </>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('designer.properties.condition.remove')}
            disabled={draft.rows.length === 1}
            onClick={() => commit({ ...draft, rows: draft.rows.filter((_, i) => i !== index) })}
            className="shrink-0 text-muted-foreground"
          >
            <X size={13} />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="w-full"
        disabled={draft.rows.length >= MAX_CONDITION_ROWS}
        onClick={() => setDraft({ ...draft, rows: [...draft.rows, { ...EMPTY_ROW }] })}
      >
        <Plus size={13} />
        {t('designer.properties.condition.add')}
      </Button>
      <ToggleControl
        label={t('designer.properties.condition.customFormula')}
        value={customFormula}
        onChange={(on) => {
          setCustomFormula(on)
          // Turning it on starts from the formula of the rows; turning it off goes back to the rows.
          commit(
            on
              ? { ...draft, formula: conditionFormula({ ...draft, formula: undefined }) }
              : { ...draft, formula: undefined },
          )
        }}
      />
      {customFormula ? (
        <Textarea
          aria-label={t('designer.properties.condition.formula')}
          value={draft.formula ?? ''}
          onChange={(event) => setDraft({ ...draft, formula: event.target.value })}
          onBlur={() => commit(draft)}
          rows={2}
          className="font-mono text-xs"
          placeholder="value == 1 && t2 > 5"
        />
      ) : (
        conditionFormula(draft) && (
          <code className="block break-all rounded-md bg-background/80 px-2 py-1 text-[10px] text-muted-foreground">
            {conditionFormula(draft)}
          </code>
        )
      )}
      {problem && (
        <p role="alert" className="text-[11px] text-destructive">
          {t(`designer.properties.condition.problems.${problem}`)}
        </p>
      )}
      <InspectorHint>{t('designer.properties.condition.hint')}</InspectorHint>
    </div>
  )
}

function operatorKey(op: BindingRuleOperator): string {
  return { '==': 'eq', '!=': 'ne', '>': 'gt', '>=': 'ge', '<': 'lt', '<=': 'le' }[op]
}

function TagPicker({
  projectId,
  label,
  tagId,
  tagName,
  tags,
  loading,
  error,
  onRetry,
  onSelect,
}: {
  projectId?: string
  label: string
  tagId: string
  tagName?: string
  tags: Parameters<typeof TagSearchCommand>[0]['tags']
  loading: boolean
  error: string | null
  onRetry: () => void
  onSelect: (tagId: string) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  if (projectId)
    return (
      <ProjectTagPicker
        projectId={projectId}
        placeholder={t('designer.properties.condition.pickTag')}
        tags={tags}
        value={tagId || undefined}
        onChange={onSelect}
        ariaLabel={tagName ? `${label}: ${tagName}` : label}
      />
    )
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={tagName ? `${label}: ${tagName}` : label}
          className={cn(TAG_TOKEN_CLASS_NAME, 'h-7 min-w-0 flex-1 justify-start truncate rounded-lg px-2 text-xs')}
        >
          <span className="truncate">{tagName ? `{${tagName}}` : t('designer.properties.condition.pickTag')}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72" side="left" align="start" aria-label={label}>
        <TagSearchCommand
          tags={tags}
          loading={loading}
          error={error}
          onRetry={onRetry}
          selectedTagId={tagId || undefined}
          onSelect={(picked) => {
            onSelect(picked.id)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
