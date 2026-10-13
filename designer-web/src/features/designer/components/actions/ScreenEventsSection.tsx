import { useTranslation } from 'react-i18next'
import { Zap } from 'lucide-react'
import { useProject } from '@/features/projects/hooks'
import { useDesignerStore } from '../../stores/designer.store'
import { selectWidgets } from '../../stores/designer.selectors'
import { EventHandlersPanel } from './EventHandlersPanel'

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
  const widgets = useDesignerStore(selectWidgets)
  const popups = widgets
    .filter((widget) => widget.type.toUpperCase() === 'POPUP')
    .map((widget) => ({ id: widget.id, name: widget.name || widget.id }))
  return (
    <section aria-labelledby="screen-events-title" className="space-y-3 p-3 text-xs">
      <div className="space-y-1">
        <h3 id="screen-events-title" className="flex items-center gap-1.5 text-sm font-semibold">
          <Zap size={14} aria-hidden="true" /> {t('scripts.handlers.screenTitle')}
        </h3>
        <p className="text-[11px] text-muted-foreground">{t('scripts.handlers.screenHint')}</p>
      </div>
      {projectId ? (
        <EventHandlersPanel
          projectId={projectId}
          screenId={screenId}
          canEdit={!!project.data && project.data.accessPermission !== 'VIEW'}
          popups={popups}
          onOpenCode={onOpenCode}
        />
      ) : null}
    </section>
  )
}
