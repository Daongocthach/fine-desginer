import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Switch } from '@/common/components/ui/switch'
import type { WidgetConfig } from '@/features/widgets/types'
import type { TagOption } from '../utils/tag-picker.utils'
import { isColorBindingProperty } from '../utils/color-binding.utils'
import { BindingFormulaEditor } from './binding-transform/BindingFormulaEditor'
import { BindingNumberFormat, BindingRangeEditor } from './binding-transform/BindingNumberEditor'
import { BindingRuleEditor } from './binding-transform/BindingRuleEditor'
import { BindingTransformPreview } from './binding-transform/BindingTransformPreview'

interface BindingTransformEditorProps {
  transform: WidgetConfig
  property?: string
  disabled?: boolean
  onChange: (transform: WidgetConfig) => void
  tags?: readonly TagOption[]
}

type Task = 'rules' | 'format' | 'range' | 'formula'

/** Task choices edit the existing transform contract without discarding other tasks. */
export function BindingTransformEditor({
  transform,
  property,
  disabled,
  onChange,
  tags = [],
}: BindingTransformEditorProps) {
  const { t } = useTranslation()
  const colorMode = isColorBindingProperty(property)
  const booleanMode = property === 'visible' || property === 'disabled' || property === 'enabled'
  const [task, setTask] = useState<Task>(() =>
    colorMode || booleanMode || (Array.isArray(transform.rules) && transform.rules.length) ? 'rules' : 'format',
  )
  const update = (patch: WidgetConfig) =>
    onChange(Object.fromEntries(Object.entries({ ...transform, ...patch }).filter(([, value]) => value !== undefined)))
  const active = {
    rules: Array.isArray(transform.rules) && transform.rules.length > 0,
    format: transform.decimals !== undefined || Boolean(transform.format),
    range: ['scale', 'offset', 'min', 'max', 'multiplier'].some((key) => transform[key] !== undefined),
    formula: Boolean(transform.formula),
  }
  const tasks: Task[] = colorMode || booleanMode ? ['rules', 'formula'] : ['format', 'range', 'rules', 'formula']
  // Previously configured number operations remain reachable on color/boolean bindings.
  if ((colorMode || booleanMode) && active.range) tasks.push('range')
  if ((colorMode || booleanMode) && active.format) tasks.push('format')
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">{t('designer.binding.guide.chooseTask')}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('designer.binding.guide.chooseTask')}>
        {tasks.map((item) => (
          <Button
            key={item}
            type="button"
            variant={task === item ? 'default' : 'outline'}
            size="xs"
            aria-pressed={task === item}
            onClick={() => setTask(item)}
          >
            {t(`designer.binding.guide.tasks.${item === 'rules' && colorMode ? 'colors' : item}`)}
            {active[item] && <span aria-label={t('designer.binding.guide.active')}>●</span>}
          </Button>
        ))}
      </div>
      {Object.values(active).filter(Boolean).length > 1 && (
        <p className="text-xs text-muted-foreground">{t('designer.binding.guide.pipeline')}</p>
      )}
      {booleanMode && (
        <div className="flex items-center gap-2 text-xs">
          <span>{t('designer.binding.guide.invert')}</span>
          <Switch
            checked={transform.invert === true}
            disabled={disabled}
            onCheckedChange={(value) => update({ invert: value || undefined })}
            aria-label={t('designer.binding.guide.invert')}
          />
        </div>
      )}
      {!booleanMode && transform.invert === true && (
        <div className="flex items-center gap-2 text-xs">
          <span>{t('designer.binding.guide.invert')}</span>
          <Switch
            checked
            disabled={disabled}
            onCheckedChange={() => update({ invert: undefined })}
            aria-label={t('designer.binding.guide.invert')}
          />
        </div>
      )}
      {task === 'rules' && (
        <BindingRuleEditor transform={transform} colorMode={colorMode} disabled={disabled} update={update} />
      )}
      {task === 'format' && <BindingNumberFormat transform={transform} disabled={disabled} update={update} />}
      {task === 'range' && <BindingRangeEditor transform={transform} disabled={disabled} update={update} />}
      {task === 'formula' && (
        <BindingFormulaEditor transform={transform} disabled={disabled} tags={tags} update={update} />
      )}
      <BindingTransformPreview transform={transform} colorMode={colorMode} />
    </div>
  )
}
