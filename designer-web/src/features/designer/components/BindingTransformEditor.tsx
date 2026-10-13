import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Switch } from '@/common/components/ui/switch'
import type { WidgetConfig } from '@/features/widgets/types'
import type { TagOption } from '../utils/tag-picker.utils'
import { TagPicker } from './TagPicker'
import {
  formulaProblem,
  BINDING_RULE_OPERATORS,
  type BindingRuleOperator,
  type BindingValueRule,
} from '@/features/widgets/utils/binding-values.utils'

interface BindingTransformEditorProps {
  transform: WidgetConfig
  disabled?: boolean
  onChange: (transform: WidgetConfig) => void
  /** Tags of the project, for the formula's extra variables. */
  tags?: readonly TagOption[]
}

const FORMULA_NAMES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

/**
 * Formula combining the bound tag (`value`) with up to 8 other tags, e.g.
 * `value && !a` (running and no fault) or `value > a` (above a set point).
 * It runs before scale, limits and rules, so rules can map its result.
 */
function FormulaEditor({
  transform,
  disabled,
  tags,
  update,
}: {
  transform: WidgetConfig
  disabled?: boolean
  tags: readonly TagOption[]
  update: (patch: WidgetConfig) => void
}) {
  const { t } = useTranslation()
  const formula = typeof transform.formula === 'string' ? transform.formula : ''
  const variables =
    transform.formulaTags && typeof transform.formulaTags === 'object' && !Array.isArray(transform.formulaTags)
      ? (transform.formulaTags as Record<string, string>)
      : {}
  const names = Object.keys(variables)
  const problem = formula.trim() ? formulaProblem(formula) : null
  const setVariables = (next: Record<string, string>) =>
    update({ formulaTags: Object.keys(next).length ? next : undefined })
  const nextName = FORMULA_NAMES.find((name) => !(name in variables))
  return (
    <div className="space-y-1.5 rounded-md bg-muted/40 p-1.5">
      <Input
        label={t('designer.binding.formula')}
        hint={problem ? undefined : t('designer.binding.formulaHint')}
        error={problem ? t('designer.binding.formulaInvalid', { message: problem }) : undefined}
        placeholder="value && !a"
        defaultValue={formula}
        onBlur={(event) => update({ formula: event.target.value.trim() ? event.target.value.trim() : undefined })}
        disabled={disabled}
        className="h-7 rounded-lg px-2 font-mono text-xs"
        labelClassName="text-[10px]"
      />
      {names.map((name) => (
        <div key={name} className="flex items-end gap-1">
          <span className="w-5 shrink-0 pb-1.5 text-center font-mono text-xs font-semibold">{name}</span>
          <TagPicker
            tags={tags}
            value={variables[name]}
            onChange={(tagId) => setVariables({ ...variables, [name]: tagId })}
            ariaLabel={t('designer.binding.formulaTag', { name })}
            className="min-w-0 flex-1"
            disabled={disabled}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('designer.binding.formulaRemoveTag', { name })}
            onClick={() => {
              const next = { ...variables }
              delete next[name]
              setVariables(next)
            }}
            disabled={disabled}
            className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
          >
            <Trash2 size={12} />
          </Button>
        </div>
      ))}
      {nextName && (
        <TagPicker
          tags={tags}
          onChange={(tagId) => setVariables({ ...variables, [nextName]: tagId })}
          disabled={disabled}
          trigger={
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="h-6 gap-1 px-2 text-[10px]"
              disabled={disabled}
            >
              <Plus size={10} /> {t('designer.binding.formulaAddTag', { name: nextName })}
            </Button>
          }
        />
      )}
    </div>
  )
}

/** Optional number from a text field; empty text removes the setting. */
function parseOptionalNumber(text: string): number | undefined {
  if (text.trim() === '') return undefined
  const value = Number(text)
  return Number.isFinite(value) ? value : undefined
}

/** "true"/"false" and numbers keep their type; anything else is text. */
function parseRuleValue(text: string): string | number | boolean {
  const trimmed = text.trim()
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  const numeric = Number(trimmed)
  return trimmed !== '' && Number.isFinite(numeric) ? numeric : text
}

function withoutUndefined(config: WidgetConfig): WidgetConfig {
  return Object.fromEntries(Object.entries(config).filter(([, value]) => value !== undefined))
}

/**
 * Value transform of one binding: scale/offset/limits/decimals for numbers,
 * invert for booleans, a `{value}` text format and value-mapping rules such as
 * thresholds that turn a value into a color or state.
 */
export function BindingTransformEditor({ transform, disabled, onChange, tags }: BindingTransformEditorProps) {
  const { t } = useTranslation()
  const rules = Array.isArray(transform.rules) ? (transform.rules as BindingValueRule[]) : []
  const update = (patch: WidgetConfig) => onChange(withoutUndefined({ ...transform, ...patch }))
  const numberField = (key: 'scale' | 'offset' | 'min' | 'max' | 'decimals', label: string) => (
    <Input
      key={key}
      label={label}
      inputMode="decimal"
      defaultValue={typeof transform[key] === 'number' ? String(transform[key]) : ''}
      onBlur={(event) => update({ [key]: parseOptionalNumber(event.target.value) })}
      disabled={disabled}
      className="h-7 rounded-lg px-2 text-xs"
      labelClassName="text-[10px]"
    />
  )
  const setRules = (next: BindingValueRule[]) => update({ rules: next.length ? next : undefined })

  return (
    <div className="space-y-2 rounded-lg border border-dashed border-border p-2">
      {tags && <FormulaEditor transform={transform} disabled={disabled} tags={tags} update={update} />}
      <div className="grid grid-cols-3 gap-1.5">
        {numberField('scale', t('designer.binding.scale'))}
        {numberField('offset', t('designer.binding.offset'))}
        {numberField('decimals', t('designer.binding.decimals'))}
        {numberField('min', t('designer.binding.min'))}
        {numberField('max', t('designer.binding.max'))}
        <div className="flex flex-col justify-end gap-1">
          <span className="text-[10px] font-medium text-muted-foreground">{t('designer.binding.invert')}</span>
          <Switch
            checked={transform.invert === true}
            onCheckedChange={(checked) => update({ invert: checked || undefined })}
            disabled={disabled}
            aria-label={t('designer.binding.invert')}
          />
        </div>
      </div>
      <Input
        label={t('designer.binding.format')}
        hint={t('designer.binding.formatHint')}
        placeholder="{value} °C"
        defaultValue={typeof transform.format === 'string' ? transform.format : ''}
        onBlur={(event) => update({ format: event.target.value.trim() ? event.target.value : undefined })}
        disabled={disabled}
        className="h-7 rounded-lg px-2 text-xs"
        labelClassName="text-[10px]"
      />
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold text-muted-foreground">{t('designer.binding.rules')}</span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="h-6 gap-1 px-2 text-[10px]"
            disabled={disabled}
            onClick={() => setRules([...rules, { op: '>=', value: 0, result: '' }])}
          >
            <Plus size={10} /> {t('designer.binding.addRule')}
          </Button>
        </div>
        {rules.length === 0 && <p className="text-[10px] text-muted-foreground">{t('designer.binding.rulesHint')}</p>}
        {rules.map((rule, index) => (
          <div
            key={`${index}:${rules.length}:${String(rule.value)}:${String(rule.result)}`}
            className="flex items-end gap-1"
          >
            <Select
              value={rule.op}
              onValueChange={(op) =>
                setRules(rules.map((item, i) => (i === index ? { ...item, op: op as BindingRuleOperator } : item)))
              }
              disabled={disabled}
            >
              <SelectTrigger
                label={t('designer.binding.ruleWhen')}
                labelClassName="text-[10px]"
                containerClassName="w-16 shrink-0"
                className="h-7 rounded-lg px-2 text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="text-xs">
                {BINDING_RULE_OPERATORS.map((op) => (
                  <SelectItem key={op} value={op}>
                    {op}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              label={t('designer.binding.ruleValue')}
              labelClassName="text-[10px]"
              containerClassName="min-w-0 flex-1"
              defaultValue={String(rule.value)}
              onBlur={(event) =>
                setRules(
                  rules.map((item, i) => (i === index ? { ...item, value: parseRuleValue(event.target.value) } : item)),
                )
              }
              disabled={disabled}
              className="h-7 rounded-lg px-2 text-xs"
            />
            <Input
              label={t('designer.binding.ruleResult')}
              labelClassName="text-[10px]"
              containerClassName="min-w-0 flex-1"
              placeholder="#ef4444"
              defaultValue={String(rule.result)}
              onBlur={(event) =>
                setRules(
                  rules.map((item, i) =>
                    i === index ? { ...item, result: parseRuleValue(event.target.value) } : item,
                  ),
                )
              }
              disabled={disabled}
              className="h-7 rounded-lg px-2 text-xs"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('designer.binding.removeRule', { index: index + 1 })}
              title={t('designer.binding.removeRule', { index: index + 1 })}
              onClick={() => setRules(rules.filter((_, i) => i !== index))}
              disabled={disabled}
              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
            >
              <Trash2 size={12} />
            </Button>
          </div>
        ))}
        {rules.length > 0 && (
          <Input
            label={t('designer.binding.defaultResult')}
            labelClassName="text-[10px]"
            defaultValue={transform.defaultResult === undefined ? '' : String(transform.defaultResult)}
            onBlur={(event) =>
              update({
                defaultResult: event.target.value.trim() === '' ? undefined : parseRuleValue(event.target.value),
              })
            }
            disabled={disabled}
            className="h-7 rounded-lg px-2 text-xs"
          />
        )}
      </div>
    </div>
  )
}
