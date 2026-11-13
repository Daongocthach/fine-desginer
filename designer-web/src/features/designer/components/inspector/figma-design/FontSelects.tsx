import { useTranslation } from 'react-i18next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { cn } from '@/utils/cn'
import { INSPECTOR_FONT_FAMILIES, INSPECTOR_FONT_WEIGHTS } from '../../../constants/inspector.constants'
import { PropRow } from '../InspectorControls'
import { INSPECTOR_FIELD_CLASS } from '../inspector-styles'
import { DEFAULT_FONT } from './figma-design.constants'

export function FontFamilySelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  const label = t('designer.inspector.fields.fontFamily')
  // A font set elsewhere (import, AI, code) is not in the list: show it instead of an empty field.
  const custom = Boolean(value) && !INSPECTOR_FONT_FAMILIES.some((font) => font.value === value)
  return (
    <PropRow label={label}>
      <Select value={value || DEFAULT_FONT} onValueChange={(next) => onChange(next === DEFAULT_FONT ? '' : next)}>
        <SelectTrigger aria-label={label} className={cn(INSPECTOR_FIELD_CLASS, 'min-w-0 flex-1')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="text-xs">
          {INSPECTOR_FONT_FAMILIES.map((font) => (
            <SelectItem
              key={font.value || DEFAULT_FONT}
              value={font.value || DEFAULT_FONT}
              style={font.value ? { fontFamily: font.value } : undefined}
            >
              {font.value ? font.label : t('designer.inspector.fields.fontDefault')}
            </SelectItem>
          ))}
          {custom && (
            <SelectItem value={value} style={{ fontFamily: value }}>
              {fontDisplayName(value)}
            </SelectItem>
          )}
        </SelectContent>
      </Select>
    </PropRow>
  )
}

/** First family of a CSS font stack, without quotes: `"Be Vietnam Pro", sans-serif` → `Be Vietnam Pro`. */
function fontDisplayName(fontFamily: string): string {
  return (
    fontFamily
      .split(',')[0]
      .trim()
      .replace(/^["']|["']$/g, '') || fontFamily
  )
}

export function FontWeightSelect({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const { t } = useTranslation()
  const label = t('designer.inspector.fields.fontWeight')
  return (
    <PropRow label={label}>
      <Select value={String(value)} onValueChange={(next) => onChange(Number(next))}>
        <SelectTrigger aria-label={label} className={cn(INSPECTOR_FIELD_CLASS, 'min-w-0 flex-1')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="text-xs">
          {INSPECTOR_FONT_WEIGHTS.map((weight) => (
            <SelectItem key={weight} value={String(weight)}>
              {t(`designer.inspector.fontWeights.w${weight}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </PropRow>
  )
}
