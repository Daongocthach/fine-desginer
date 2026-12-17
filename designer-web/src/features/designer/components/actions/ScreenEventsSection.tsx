import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useProject } from '@/features/projects/hooks'
import { useProjectScreens } from '@/features/screens/hooks'
import { selectWidgets } from '../../stores/designer.selectors'
import { useDesignerStore } from '../../stores/designer.store'
import { EventHandlersPanel } from './EventHandlersPanel'
import { model3DTargetOptions } from './event-action-meta.utils'

/** "Events" of the screen in the inspector when no widget is selected. */
export function ScreenEventsSection({
  projectId,
  screenId,
  onOpenCode,
}: {
  projectId?: string
  screenId: string
  onOpenCode?: (assetId?: string) => void
}) {
  const { t } = useTranslation()
  const project = useProject(projectId)
  const screens = useProjectScreens(projectId)
  const widgets = useDesignerStore(selectWidgets)
  const model3DWidgets = useMemo(() => model3DTargetOptions(widgets), [widgets])
  const popups = (screens.data ?? []).filter((screen) => screen.type === 'POPUP').map(({ id, name }) => ({ id, name }))
  return (
    <section aria-labelledby="screen-events-title" className="space-y-3 p-3 text-xs">
      <div className="space-y-1">
        <h3 id="screen-events-title" className="text-sm font-semibold">
          {t('scripts.handlers.screenTitle')}
        </h3>
      </div>
      {projectId ? (
        <EventHandlersPanel
          projectId={projectId}
          screenId={screenId}
          canEdit={!!project.data && project.data.accessPermission !== 'VIEW'}
          popups={popups}
          model3DWidgets={model3DWidgets}
          onOpenCode={onOpenCode}
        />
      ) : null}
    </section>
  )
}
