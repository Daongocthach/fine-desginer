import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { ColorInput } from '@/common/components/ui/color-input'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { WidgetConfig } from '@/features/widgets/types'
import {
  BINDING_RULE_OPERATORS,
  type BindingRuleOperator,
  type BindingValueRule,
} from '@/features/widgets/utils/binding-values.utils'
import { parseBindingSample, colorRulePreset } from '../../utils/binding-transform.utils'

export function BindingRuleEditor({
  transform,
  colorMode,
  disabled,
  update,
}: {
  transform: WidgetConfig
  colorMode: boolean
  disabled?: boolean
  update: (patch: WidgetConfig) => void
}) {
  const { t } = useTranslation()
  const rules = Array.isArray(transform.rules) ? (transform.rules as BindingValueRule[]) : []
  const setRules = (next: BindingValueRule[]) => update({ rules: next.length ? next : undefined })
  return (
    <div className="space-y-3">
      {colorMode && (
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">{t('designer.binding.guide.presetHelp')}</p>
          <div className="flex flex-wrap gap-2">
            {(['boolean', 'threshold', 'states'] as const).map((preset) => (
              <Button
                key={preset}
                type="button"
                variant="outline"
                size="xs"
                disabled={disabled}
                onClick={() => update(colorRulePreset(preset))}
              >
                {t(`designer.binding.guide.presets.${preset}`)}
              </Button>
            ))}
          </div>
          {rules.length > 0 && (
            <p className="text-3xs text-muted-foreground">{t('designer.binding.guide.presetReplace')}</p>
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t('designer.binding.guide.firstMatch')}</p>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-3xs font-semibold text-muted-foreground">{t('designer.binding.rules')}</span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="h-6 gap-1 px-2 text-3xs"
            disabled={disabled}
            onClick={() => setRules([...rules, { op: '>=', value: 0, result: colorMode ? '#22c55e' : '' }])}
          >
            <Plus size={10} /> {t('designer.binding.addRule')}
          </Button>
        </div>
        {rules.length === 0 && <p className="text-3xs text-muted-foreground">{t('designer.binding.rulesHint')}</p>}
        {rules.map((rule, index) => (
          <div
            key={`${index}:${rules.length}:${String(rule.value)}`}
            className="grid grid-cols-[112px_minmax(0,1fr)_28px] items-end gap-2 rounded-lg border border-border p-2"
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
                labelClassName="text-3xs"
                containerClassName="w-28 shrink-0"
                className="h-7 px-2 text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="text-xs">
                {BINDING_RULE_OPERATORS.map((op) => (
                  <SelectItem key={op} value={op}>
                    {t(`designer.binding.guide.operators.${BINDING_RULE_OPERATORS.indexOf(op)}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              label={t('designer.binding.ruleValue')}
              labelClassName="text-3xs"
              containerClassName="min-w-0 flex-1"
              defaultValue={String(rule.value)}
              onBlur={(event) =>
                setRules(
                  rules.map((item, i) =>
                    i === index ? { ...item, value: parseBindingSample(event.target.value) } : item,
                  ),
                )
              }
              disabled={disabled}
              className="h-7 px-2 text-xs"
            />
            {colorMode ? (
              <ColorInput
                label={t('designer.binding.ruleResult')}
                labelClassName="text-3xs"
                containerClassName="col-span-2 col-start-1 row-start-2 min-w-0"
                value={String(rule.result)}
                onValueChange={(result) => setRules(rules.map((item, i) => (i === index ? { ...item, result } : item)))}
                showOpacity={false}
                placeholder="#22c55e"
                disabled={disabled}
                className="h-7 px-2 text-xs"
              />
            ) : (
              <Input
                label={t('designer.binding.ruleResult')}
                labelClassName="text-3xs"
                containerClassName="col-span-2 col-start-1 row-start-2 min-w-0"
                defaultValue={String(rule.result)}
                onBlur={(event) =>
                  setRules(
                    rules.map((item, i) =>
                      i === index ? { ...item, result: parseBindingSample(event.target.value) } : item,
                    ),
                  )
                }
                disabled={disabled}
                className="h-7 px-2 text-xs"
              />
            )}
            <SimpleTooltip content={t('designer.binding.removeRule', { index: index + 1 })}>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('designer.binding.removeRule', { index: index + 1 })}
                onClick={() => setRules(rules.filter((_, i) => i !== index))}
                disabled={disabled}
                className="col-start-3 row-start-1"
              >
                <Trash2 size={12} />
              </Button>
            </SimpleTooltip>
          </div>
        ))}
        {rules.length > 0 &&
          (colorMode ? (
            <ColorInput
              label={t('designer.binding.defaultResult')}
              labelClassName="text-3xs"
              value={transform.defaultResult === undefined ? '' : String(transform.defaultResult)}
              onValueChange={(defaultResult) => update({ defaultResult: defaultResult.trim() || undefined })}
              placeholder="#ef4444"
              showOpacity={false}
              disabled={disabled}
              className="h-7 px-2 text-xs"
            />
          ) : (
            <Input
              label={t('designer.binding.defaultResult')}
              labelClassName="text-3xs"
              defaultValue={transform.defaultResult === undefined ? '' : String(transform.defaultResult)}
              onBlur={(event) =>
                update({
                  defaultResult: event.target.value.trim() === '' ? undefined : parseBindingSample(event.target.value),
                })
              }
              disabled={disabled}
              className="h-7 px-2 text-xs"
            />
          ))}
      </div>
    </div>
  )
}
