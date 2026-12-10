import { Workflow } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Spinner } from '@/common/components/ui/spinner'
import type { Model3DPart, Model3DSettings, WidgetConfig } from '@/features/widgets/types'
import { siblingPartKeys } from '@/features/widgets/utils/model-3d.utils'
import { useModel3DJointDetection } from '../../hooks/useModel3DJointDetection'
import { InspectorButton } from './InspectorButtons'
import { InspectorSection } from '../InspectorSection'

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
    <InspectorSection id="model3d.detect" title={t('designer.model3d.editor.sections.detect')}>
      <div className="flex flex-wrap gap-1">
        {siblings.length > 1 && (
          <InspectorButton type="button" disabled={detecting} onClick={() => void detect(siblings, part.key)}>
            {detecting ? <Spinner className="size-3" /> : <Workflow size={12} aria-hidden="true" />}
            {t('designer.model3d.joint.detectFromBase')}
          </InspectorButton>
        )}
        {part.children.length > 1 && (
          <InspectorButton type="button" disabled={detecting} onClick={() => void detect([part.key])}>
            {detecting ? <Spinner className="size-3" /> : <Workflow size={12} aria-hidden="true" />}
            {t('designer.model3d.joint.detectChildren')}
          </InspectorButton>
        )}
      </div>
    </InspectorSection>
  )
}
