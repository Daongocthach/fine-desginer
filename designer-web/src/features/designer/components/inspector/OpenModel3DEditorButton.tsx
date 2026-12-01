import { Rotate3D } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { openModel3DEditor } from '../../hooks/useModel3DEditorRoute'
import { InspectorHint } from './InspectorControls'

/** Opens the full-screen 3D editor of a MODEL_3D widget (also: double-click the widget on the canvas). */
export function OpenModel3DEditorButton({ widgetId, hint = false }: { widgetId: string; hint?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-1.5">
      <Button type="button" size="xs" className="w-full gap-1.5" onClick={() => openModel3DEditor(widgetId)}>
        <Rotate3D size={13} aria-hidden="true" />
        {t('designer.model3d.editor.open')}
      </Button>
      {hint && <InspectorHint>{t('designer.model3d.editor.hint')}</InspectorHint>}
    </div>
  )
}
