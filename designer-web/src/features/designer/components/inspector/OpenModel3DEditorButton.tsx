import { Rotate3D } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { openModel3DEditor } from '../../hooks/useModel3DEditorRoute'
import { InspectorHint } from './InspectorControls'
import { InspectorButton } from './InspectorButtons'

/** Opens the full-screen 3D editor of a MODEL_3D widget (also: double-click the widget on the canvas). */
export function OpenModel3DEditorButton({ widgetId, hint = false }: { widgetId: string; hint?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-1.5">
      <InspectorButton tone="primary" type="button" className="w-full" onClick={() => openModel3DEditor(widgetId)}>
        <Rotate3D size={13} aria-hidden="true" />
        {t('designer.model3d.editor.open')}
      </InspectorButton>
      {hint && <InspectorHint>{t('designer.model3d.editor.hint')}</InspectorHint>}
    </div>
  )
}
