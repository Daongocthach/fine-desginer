import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import type { WidgetConfig } from '@/features/widgets/types'
import type { TagOption } from '../../utils/tag-picker.utils'
import { TagPicker } from '../TagPicker'
import { formulaProblem } from '@/features/widgets/utils/binding-values.utils'

const FORMULA_NAMES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

/**
 * Formula combining the bound tag (`value`) with up to 8 other tags, e.g.
 * `value && !a` (running and no fault) or `value > a` (above a set point).
 * It runs before scale, limits and rules, so rules can map its result.
 */
export function BindingFormulaEditor({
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
      <p className="text-xs text-muted-foreground">{t('designer.binding.guide.formulaHelp')}</p>
      <Input
        label={t('designer.binding.formula')}
        hint={problem ? undefined : t('designer.binding.formulaHint')}
        error={problem ? t('designer.binding.formulaInvalid', { message: problem }) : undefined}
        placeholder="value && !a"
        defaultValue={formula}
        onBlur={(event) => update({ formula: event.target.value.trim() ? event.target.value.trim() : undefined })}
        disabled={disabled}
        className="h-7 px-2 font-mono text-xs"
        labelClassName="text-3xs"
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
            <Button type="button" variant="outline" size="xs" className="h-6 gap-1 px-2 text-3xs" disabled={disabled}>
              <Plus size={10} /> {t('designer.binding.formulaAddTag', { name: nextName })}
            </Button>
          }
        />
      )}
    </div>
  )
}
