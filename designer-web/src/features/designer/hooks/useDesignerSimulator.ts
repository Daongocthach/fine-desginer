import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import type { Project } from '@/features/projects/types'
import { useTagValues } from '@/features/tags/hooks'
import type { TagValueSnapshot } from '@/features/tags/types'
import { boundTagIds } from '@/features/widgets/utils/binding-values.utils'
import { selectWidgets } from '../stores/designer.selectors'
import { useDesignerStore } from '../stores/designer.store'

export type SimulatorStatus = 'idle' | 'loading' | 'connected' | 'error'

const NO_TAG_VALUES: TagValueSnapshot = {}

/**
 * Live tag values shown on the canvas while simulating. Simulation is only
 * available while the project is stopped; a running project feeds runtime instead.
 */
export function useDesignerSimulator(projectId: string | undefined, project: Project | undefined) {
  const { t } = useTranslation()
  const widgets = useDesignerStore(selectWidgets)
  const [enabled, setEnabled] = useState(false)
  const projectRunning = project?.status === 'RUNNING'
  const active = enabled && !projectRunning
  const tagIds = useMemo(() => boundTagIds(widgets), [widgets])
  const tagValuesQuery = useTagValues(projectId, {
    mode: 'live',
    enabled: active && project?.status === 'STOPPED',
    consumer: 'designer',
    tagIds,
  })
  const tagValues = active ? (tagValuesQuery.data?.values ?? NO_TAG_VALUES) : NO_TAG_VALUES
  // isLoading (no data yet) instead of isFetching, which flips twice per poll
  // and would re-render the whole editor on each flip.
  const status: SimulatorStatus = !active
    ? 'idle'
    : tagValuesQuery.isError || Boolean(tagValuesQuery.data?.errors.length)
      ? 'error'
      : tagValuesQuery.isLoading
        ? 'loading'
        : 'connected'

  const toggle = useCallback(() => {
    if (projectRunning) {
      setEnabled(false)
      toast.warning(t('designerHeader.stopProjectForSimulator'))
      return
    }
    setEnabled((current) => !current)
  }, [projectRunning, t])

  const disable = useCallback(() => setEnabled(false), [])

  return { active, status, tagValues, toggle, disable }
}
