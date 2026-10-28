import { RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import type { Model3DSettings, Model3DUpAxis, WidgetConfig } from '@/features/widgets/types'
import { InspectorHint, NumberControl, SegmentedControl } from './InspectorControls'

interface Props {
  settings: Model3DSettings
  onConfigChange: (patch: WidgetConfig) => void
}

/** Shared by the inspector and the interactive viewer so adjustments are visible immediately. */
export function Model3DPlacementControls({ settings, onConfigChange }: Props) {
  const { t } = useTranslation()
  const changeVector = (field: 'modelRotation' | 'gridOffset', index: number, value: number) => {
    const vector = [...settings[field]]
    vector[index] = value
    onConfigChange(field === 'modelRotation' ? { modelRotation: vector, camera: undefined } : { gridOffset: vector })
  }
  return (
    <div className="space-y-3">
      <SegmentedControl<Model3DUpAxis>
        label={t('designer.model3d.upAxis')}
        value={settings.upAxis}
        options={(['X', 'Y', 'Z'] as const).map((value) => ({ value, label: value }))}
        onChange={(upAxis) => onConfigChange({ upAxis, camera: undefined })}
      />
      <InspectorHint>{t('designer.model3d.orientationHint')}</InspectorHint>
      <div className="space-y-2">
        {(['X', 'Y', 'Z'] as const).map((axis, index) => (
          <NumberControl
            key={axis}
            label={t('designer.model3d.modelRotation', { axis })}
            value={settings.modelRotation[index]}
            step={90}
            unit="°"
            onChange={(value) => changeVector('modelRotation', index, value)}
          />
        ))}
        <Button
          variant="ghost"
          size="xs"
          onClick={() => onConfigChange({ modelRotation: [0, 0, 0], camera: undefined })}
        >
          <RotateCcw size={12} aria-hidden="true" />
          {t('designer.model3d.resetOrientation')}
        </Button>
      </div>
      <div className="space-y-2 border-t border-border pt-3">
        <p className="text-xs font-semibold">{t('designer.model3d.groundPosition')}</p>
        <InspectorHint>{t('designer.model3d.groundHint')}</InspectorHint>
        {(['X', 'Y', 'Z'] as const).map((axis, index) => (
          <NumberControl
            key={axis}
            label={t('designer.model3d.groundOffset', { axis })}
            value={settings.gridOffset[index]}
            step={1}
            unit="%"
            onChange={(value) => changeVector('gridOffset', index, value)}
          />
        ))}
        <Button variant="ghost" size="xs" onClick={() => onConfigChange({ gridOffset: [0, 0, 0] })}>
          <RotateCcw size={12} aria-hidden="true" />
          {t('designer.model3d.resetGround')}
        </Button>
      </div>
    </div>
  )
}
