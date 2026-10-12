import { useTranslation } from 'react-i18next'
import type { WidgetConfig } from '@/features/widgets/types'
import { cn } from '@/utils/cn'
import type { StylePreset } from '../../constants/style-presets.constants'
import { InspectorSection } from '../InspectorSection'

/** One-click styles of a widget type (applied as a plain config patch, so they stay editable). */
export function StylePresets({
  presets,
  onConfigChange,
}: {
  presets: readonly StylePreset[]
  onConfigChange: (patch: WidgetConfig) => void
}) {
  const { t } = useTranslation()
  return (
    <InspectorSection id="design.presets" title={t('designer.inspector.fields.presetsTitle')}>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={cn(
              'h-7 rounded-lg border border-input/80 bg-field/70 px-2.5 text-[11px] font-medium text-foreground',
              'transition-colors hover:bg-field-hover focus-visible:outline-2 focus-visible:outline-ring',
            )}
            onClick={() => onConfigChange(preset.patch)}
          >
            {t(`designer.inspector.fields.${preset.labelKey}`)}
          </button>
        ))}
      </div>
    </InspectorSection>
  )
}
