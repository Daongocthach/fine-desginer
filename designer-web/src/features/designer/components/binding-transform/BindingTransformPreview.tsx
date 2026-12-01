import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/common/components/ui/input'
import type { WidgetConfig } from '@/features/widgets/types'
import type { TagValueSnapshot } from '@/features/tags/types'
import { isGradientPaint, paintToCss } from '@/common/utils/color-paint.utils'
import { applyFormula, applyTransform, formulaTagsOf } from '@/features/widgets/utils/binding-values.utils'
import { parseBindingSample } from '../../utils/binding-transform.utils'

export function BindingTransformPreview({ transform, colorMode }: { transform: WidgetConfig; colorMode: boolean }) {
  const { t } = useTranslation()
  const [sample, setSample] = useState(colorMode ? 'true' : '85')
  const [extras, setExtras] = useState<Record<string, string>>({})
  const variables = formulaTagsOf({ transform })
  const snapshot: TagValueSnapshot = {}
  for (const [name, tagId] of Object.entries(variables)) {
    if (extras[name] !== undefined && extras[name] !== '')
      snapshot[tagId] = { value: parseBindingSample(extras[name]), quality: 'Good', timestamp: '', datasourceId: '' }
  }
  const calculated = applyFormula(parseBindingSample(sample), 'Good', { transform }, snapshot)
  const result = calculated === undefined ? undefined : applyTransform(calculated, { transform })
  const isColor =
    colorMode &&
    typeof result === 'string' &&
    (isGradientPaint(result) ||
      typeof CSS === 'undefined' ||
      typeof CSS.supports !== 'function' ||
      CSS.supports('color', result))
  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
      <Input
        label={t('designer.binding.guide.tryValue')}
        hint={t('designer.binding.guide.tryHelp')}
        value={sample}
        onChange={(event) => setSample(event.target.value)}
      />
      {Object.keys(variables).map((name) => (
        <Input
          key={name}
          label={t('designer.binding.guide.tryVariable', { name })}
          value={extras[name] ?? ''}
          onChange={(event) => setExtras({ ...extras, [name]: event.target.value })}
        />
      ))}
      <div role="status" aria-live="polite" className="flex min-w-0 items-center gap-2 text-sm">
        <span className="text-muted-foreground">{t('designer.binding.guide.previewResult')}</span>
        {isColor && (
          <span
            aria-hidden="true"
            className="size-7 shrink-0 rounded-lg border border-border"
            style={paintToCss(String(result), 'background')}
          />
        )}
        <span className="break-all font-mono">
          {result === undefined ? t('designer.binding.guide.noResult') : String(result)}
        </span>
      </div>
    </div>
  )
}
