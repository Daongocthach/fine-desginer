import { MousePointerClick } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Model3DSettings, WidgetConfig } from '@/features/widgets/types'
import { InspectorSection } from '../InspectorSection'
import { InspectorButton } from '../inspector/InspectorButtons'
import { InspectorHint, ToggleControl } from '../inspector/InspectorControls'
import { Model3DPlacementControls } from '../inspector/Model3DPlacementControls'

/**
 * Inspector of the 3D editor while nothing is selected, as the designer shows
 * the screen's properties: how the model stands and what the scene shows.
 */
export function Model3DSceneSettings({
  settings,
  onConfigChange,
}: {
  settings: Model3DSettings
  onConfigChange: (patch: WidgetConfig) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <div className="flex items-start gap-2 bg-card px-3 py-3 text-xs text-muted-foreground">
        <MousePointerClick size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
        <span>{t('designer.model3d.editor.sceneHint')}</span>
      </div>
      <InspectorSection id="model3d.scene" title={t('designer.model3d.sectionDisplay')}>
        <Model3DPlacementControls settings={settings} onConfigChange={onConfigChange} />
        <ToggleControl
          label={t('designer.model3d.showGrid')}
          value={settings.showGrid}
          onChange={(showGrid) => onConfigChange({ showGrid })}
        />
        <ToggleControl
          label={t('designer.model3d.wireframe')}
          value={settings.wireframe}
          onChange={(wireframe) => onConfigChange({ wireframe })}
        />
        <ToggleControl
          label={t('designer.model3d.allowOrbit')}
          value={settings.allowOrbit}
          onChange={(allowOrbit) => onConfigChange({ allowOrbit })}
        />
        <ToggleControl
          label={t('designer.model3d.autoRotate')}
          value={settings.autoRotate}
          onChange={(autoRotate) => onConfigChange({ autoRotate })}
        />
        {settings.camera && (
          <div className="flex items-center justify-between gap-2">
            <InspectorHint>{t('designer.model3d.cameraSaved')}</InspectorHint>
            <InspectorButton type="button" onClick={() => onConfigChange({ camera: undefined })}>
              {t('designer.model3d.resetCamera')}
            </InspectorButton>
          </div>
        )}
      </InspectorSection>
    </>
  )
}
