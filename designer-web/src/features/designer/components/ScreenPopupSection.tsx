import { useTranslation } from 'react-i18next'
import type { PopupScreenConfig } from '@/features/screens/types/screen.types'
import { Input } from '@/common/components/ui/input'
import { FigmaColorPill } from './FigmaField'
import { InspectorFlatSection, InspectorToggle } from './InspectorSection'
import { NumberControl, PropRow, SelectControl } from './inspector/InspectorControls'

export function ScreenPopupSection({ config = {}, onChange }: {
  config?: PopupScreenConfig
  onChange: (config: PopupScreenConfig) => void
}) {
  const { t } = useTranslation()
  const position = config.position ?? 'center'
  const set = (patch: Partial<PopupScreenConfig>) => onChange({ ...config, ...patch })
  return (
    <InspectorFlatSection title={t('designer.properties.popupSection')} id="screen.popup">
      <Input
        label={t('designer.properties.popupTitle')}
        maxLength={200}
        value={config.title ?? ''}
        onChange={(event) => set({ title: event.target.value })}
      />
      <PropRow label={t('designer.properties.popupBackdropColor')}>
        <FigmaColorPill
          ariaLabel={t('designer.properties.popupBackdropColor')}
          color={config.backdropColor ?? 'rgba(15, 23, 42, 0.55)'}
          onChangeColor={(backdropColor) => set({ backdropColor })}
        />
      </PropRow>
      <InspectorToggle
        label={t('designer.properties.popupCloseOnBackdrop')}
        value={config.closeOnBackdrop !== false}
        onChange={(closeOnBackdrop) => set({ closeOnBackdrop })}
      />
      <SelectControl
        label={t('designer.properties.popupPosition')}
        value={position === 'center' ? 'center' : 'coordinates'}
        options={[
          { value: 'center', label: t('designer.properties.popupCenter') },
          { value: 'coordinates', label: t('designer.properties.popupCoordinates') },
        ]}
        onChange={(value) => set({ position: value === 'center' ? 'center' : { x: 0, y: 0 } })}
      />
      {position !== 'center' && <>
        <NumberControl label="X" prefix="X" value={position.x} onChange={(x) => set({ position: { ...position, x } })} />
        <NumberControl label="Y" prefix="Y" value={position.y} onChange={(y) => set({ position: { ...position, y } })} />
      </>}
    </InspectorFlatSection>
  )
}
