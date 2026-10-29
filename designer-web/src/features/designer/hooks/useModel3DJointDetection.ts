import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { detectModelJoints } from '@/features/widgets/services/model-asset.service'
import type { Model3DPart, Model3DSettings, WidgetConfig } from '@/features/widgets/types'
import { withDetectedJoints } from '@/features/widgets/utils/model-3d.utils'

function partName(tree: readonly Model3DPart[], key: string): string {
  for (const part of tree) {
    if (part.key === key) return part.name
    if (key.startsWith(`${part.key}/`)) return partName(part.children, key)
  }
  return key
}

/**
 * Asks the server for the joints between parts of a MODEL_3D widget's model
 * and writes them into `config.parts` (parent, origin, axis of each part).
 */
export function useModel3DJointDetection(
  projectId: string | undefined,
  settings: Model3DSettings,
  tree: readonly Model3DPart[],
  onConfigChange: (patch: WidgetConfig) => void,
) {
  const { t } = useTranslation()
  const [detecting, setDetecting] = useState(false)
  // The parts may change while the server works: apply to the latest ones.
  const partsRef = useRef(settings.parts)
  useEffect(() => {
    partsRef.current = settings.parts
  }, [settings.parts])

  const detect = async (keys: string[], base?: string) => {
    if (!projectId || !settings.modelUrl || detecting) return
    setDetecting(true)
    try {
      const detection = await detectModelJoints(projectId, settings.modelUrl, keys, base)
      if (detection.joints.length) onConfigChange({ parts: withDetectedJoints(partsRef.current, detection) })
      const missing = detection.unlinked.map((key) => partName(tree, key)).join(', ')
      if (!detection.joints.length) toast.error(t('designer.model3d.joint.detectNone'))
      else if (missing)
        toast.warning(t('designer.model3d.joint.detectPartial', { count: detection.joints.length, missing }))
      else toast.success(t('designer.model3d.joint.detectDone', { count: detection.joints.length }))
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.model3d.joint.detectFailed')))
    } finally {
      setDetecting(false)
    }
  }

  return { detecting, detect }
}
