import { useTranslation } from 'react-i18next'
import type { WidgetConfig } from '@/features/widgets/types'
import { Button } from '@/common/components/ui/button'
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
          <Button
            key={preset.id}
            type="button"
            variant="outline"
            size="xs"
            className={cn(
              'border-input/80 bg-field/70 text-2xs shadow-none',
              'transition-colors hover:border-input/80 hover:bg-field-hover hover:text-foreground active:scale-100',
            )}
            onClick={() => onConfigChange(preset.patch)}
          >
            {t(`designer.inspector.fields.${preset.labelKey}`)}
          </Button>
        ))}
      </div>
    </InspectorSection>
  )
}
