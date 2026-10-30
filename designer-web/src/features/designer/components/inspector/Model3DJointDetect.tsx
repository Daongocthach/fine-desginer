import { Loader2, Workflow } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import type { Model3DPart, Model3DSettings, WidgetConfig } from '@/features/widgets/types'
import { siblingPartKeys } from '@/features/widgets/utils/model-3d.utils'
import { useModel3DJointDetection } from '../../hooks/useModel3DJointDetection'
import { InspectorHint } from './InspectorControls'

interface Model3DJointDetectProps {
  projectId?: string
  part: Model3DPart
  tree: readonly Model3DPart[]
  settings: Model3DSettings
  onConfigChange: (patch: WidgetConfig) => void
}

/**
 * Finds the joints of a robot or machine from its round faces: among the
 * selected part and the parts beside it (the selected part is the base), or
 * among the selected assembly's children.
 */
export function Model3DJointDetect({ projectId, part, tree, settings, onConfigChange }: Model3DJointDetectProps) {
  const { t } = useTranslation()
  const { detecting, detect } = useModel3DJointDetection(projectId, settings, tree, onConfigChange)
  const siblings = siblingPartKeys(tree, part.key)
  if (!projectId || settings.modelFormat !== 'glb') return null
  return (
    <div className="space-y-1.5 border-t border-border p-3">
      <p className="text-xs text-muted-foreground">{t('designer.model3d.joint.detect')}</p>
      <div className="flex flex-wrap gap-1">
        {siblings.length > 1 && (
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={detecting}
            onClick={() => void detect(siblings, part.key)}
          >
            {detecting ? (
              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
            ) : (
              <Workflow size={12} aria-hidden="true" />
            )}
            {t('designer.model3d.joint.detectFromBase')}
          </Button>
        )}
        {part.children.length > 1 && (
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={detecting}
            onClick={() => void detect([part.key])}
          >
            {detecting ? (
              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
            ) : (
              <Workflow size={12} aria-hidden="true" />
            )}
            {t('designer.model3d.joint.detectChildren')}
          </Button>
        )}
      </div>
      <InspectorHint>{t('designer.model3d.joint.detectHint')}</InspectorHint>
    </div>
  )
}
