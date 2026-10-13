import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useProjectCode } from '@/features/project-code/hooks/useProjectCode'
import { useProjectScreens } from '@/features/screens/hooks'
import { useProjectTags } from '@/features/tags/hooks'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { DESIGNER_WIDGET_EVENTS } from '@/features/widgets/utils/event-actions.utils'
import type { DesignerWidget, WidgetAction } from '@/features/widgets/types'
import { EventActionsEditor } from './actions/EventActionsEditor'

const WRITABLE_ACCESS = new Set(['WRITE', 'READ_WRITE'])

interface WidgetActionsPanelProps {
  projectId?: string
  widget: DesignerWidget
  widgets: DesignerWidget[]
  onChange: (actions: WidgetAction[]) => void
  /** Hide the heading when a surrounding group already shows it. */
  showTitle?: boolean
  /** Opens the code manager (at a script). */
  onOpenCode?: (assetId?: string) => void
}

/**
 * Actions of a widget, per event (click, load, value change, input change).
 * Each event runs its chain in order: navigate, popups, tag writes and scripts.
 */
export function WidgetActionsPanel({
  projectId,
  widget,
  widgets,
  onChange,
  showTitle = true,
  onOpenCode,
}: WidgetActionsPanelProps) {
  const { t } = useTranslation()
  const screensQuery = useProjectScreens(projectId)
  const tagsQuery = useProjectTags(projectId)
  const codeQuery = useProjectCode(projectId)
  const pages = useMemo(
    () =>
      (screensQuery.data ?? [])
        .filter((screen) => screen.type === 'PAGE')
        .map((screen) => ({
          id: screen.id,
          name:
            screen.id === widget.screenId
              ? t('designer.actionsPanel.currentScreenOption', { name: screen.name })
              : screen.name,
        })),
    [screensQuery.data, t, widget.screenId],
  )
  const popups = useMemo(
    () =>
      widgets
        .filter((item) => item.type.toUpperCase() === 'POPUP')
        .map((popup) => ({
          id: popup.id,
          name: popup.name || (typeof popup.config.title === 'string' ? popup.config.title : popup.id),
          disabled: popup.id === widget.id,
        })),
    [widget.id, widgets],
  )
  const tags = useMemo(
    () => (tagsQuery.data ?? []).filter((tag) => tagBelongsToProject(tag, projectId)),
    [projectId, tagsQuery.data],
  )
  const writableTags = useMemo(
    () => tags.filter((tag) => WRITABLE_ACCESS.has((tag.access ?? '').toUpperCase())),
    [tags],
  )
  const boundTagIds = new Set((widget.bindings ?? []).map((binding) => binding.tagId).filter(Boolean))
  const watchableTags = tags.filter((tag) => boundTagIds.has(tag.id))
  const scripts = useMemo(() => (codeQuery.data ?? []).filter((item) => item.kind === 'SCRIPT'), [codeQuery.data])

  return (
    <section className="space-y-3">
      {showTitle && (
        <h3 className="border-b border-border pb-2 font-semibold text-foreground">
          {t('designer.properties.actions')}
        </h3>
      )}
      <EventActionsEditor
        actions={widget.actions}
        events={DESIGNER_WIDGET_EVENTS}
        pinnedEvents={['CLICK']}
        onChange={onChange}
        disabled={!projectId}
        pages={pages}
        popups={popups}
        scripts={scripts}
        tags={tags}
        writableTags={writableTags}
        watchableTags={watchableTags}
        onOpenCode={onOpenCode}
      />
      {screensQuery.isError && (
        <p role="alert" className="text-[11px] text-destructive">
          {t('designer.properties.loadScreensError')}
        </p>
      )}
      <p className="text-[11px] text-muted-foreground">{t('scripts.actions.runtimeOnlyHint')}</p>
    </section>
  )
}
