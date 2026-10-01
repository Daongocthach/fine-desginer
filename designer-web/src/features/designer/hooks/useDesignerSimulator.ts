import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import type { Project } from '@/features/projects/types'

export type { SimulatorStatus } from './useSimulatorValues'

/**
 * Whether the canvas simulates live tag values. Simulation is only available
 * while the project is stopped; a running project feeds runtime instead. The
 * values themselves come from `DesignerSimulatorProvider`, so this hook (and
 * the editor that calls it) does not re-render when they change.
 */
export function useDesignerSimulator(project: Project | undefined) {
  const { t } = useTranslation()
  const [enabled, setEnabled] = useState(false)
  const projectRunning = project?.status === 'RUNNING'
  const active = enabled && !projectRunning

  const toggle = useCallback(() => {
    if (projectRunning) {
      setEnabled(false)
      toast.warning(t('designerHeader.stopProjectForSimulator'))
      return
    }
    setEnabled((current) => !current)
  }, [projectRunning, t])

  const disable = useCallback(() => setEnabled(false), [])

  return { active, toggle, disable }
}
