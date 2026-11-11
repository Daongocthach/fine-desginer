import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useProjectCode } from '@/features/project-code/hooks/useProjectCode'
import { useProjectLanguages } from '@/features/projects/hooks'
import { useProjectScreens } from '@/features/screens/hooks'
import { useProjectTags } from '@/features/tags/hooks'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { DESIGNER_WIDGET_EVENTS, normalizeEventName } from '@/features/widgets/utils/event-actions.utils'
import type { DesignerWidget, WidgetAction } from '@/features/widgets/types'
import { EventActionsEditor } from './actions/EventActionsEditor'
import { useScreenWidgets } from '@/features/widgets/hooks'
import { masterScreenIdOf } from '@/features/runtime/utils/runtime-stage.utils'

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
  /**
   * Actions and events to edit instead of the widget's own (a MODEL_3D part's
   * PART_CLICK chain); `onChange` then receives just those actions.
   */
  scope?: { actions: WidgetAction[]; events: readonly string[] }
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
  scope,
}: WidgetActionsPanelProps) {
  const { t } = useTranslation()
  const screensQuery = useProjectScreens(projectId)
  const tagsQuery = useProjectTags(projectId)
  const codeQuery = useProjectCode(projectId)
  const languagesQuery = useProjectLanguages(projectId)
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
  // Popups of the master (frame) screen open from this screen too.
  const currentScreen = screensQuery.data?.find((screen) => screen.id === widget.screenId)
  const masterId = masterScreenIdOf(currentScreen?.config, widget.screenId)
  const masterWidgetsQuery = useScreenWidgets(masterId)
  const masterWidgets = masterWidgetsQuery.data
  const screenWidgets = useMemo(
    () => (masterId && masterWidgets?.length ? [...widgets, ...masterWidgets] : widgets),
    [masterId, masterWidgets, widgets],
  )
  const popups = useMemo(() => {
    const own = new Set(widgets.map((item) => item.id))
    const popupWidgets = screenWidgets
      .filter((item) => item.type.toUpperCase() === 'POPUP')
      .map((popup) => {
        const name = popup.name || (typeof popup.config.title === 'string' ? popup.config.title : popup.id)
        return {
          id: popup.id,
          name: own.has(popup.id) ? name : t('designer.actionsPanel.masterPopupOption', { name }),
          disabled: popup.id === widget.id,
        }
      })
    // Popup screens of the project: opened by id like any other popup.
    const popupScreens = (screensQuery.data ?? [])
      .filter((screen) => screen.type === 'POPUP')
      .map((screen) => ({ id: screen.id, name: screen.name, disabled: false }))
    return [...popupWidgets, ...popupScreens]
  }, [screenWidgets, screensQuery.data, t, widget.id, widgets])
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
  // PART_CLICK chains are edited per part (MODEL_3D Data tab), not here; they are kept as they are.
  const partActions = (widget.actions ?? []).filter((action) => normalizeEventName(action.event) === 'PART_CLICK')
  const ownActions = (widget.actions ?? []).filter((action) => normalizeEventName(action.event) !== 'PART_CLICK')

  return (
    <section className="space-y-3">
      {showTitle && (
        <h3 className="border-b border-border pb-2 font-semibold text-foreground">
          {t('designer.properties.actions')}
        </h3>
      )}
      <EventActionsEditor
        actions={scope?.actions ?? ownActions}
        events={scope?.events ?? DESIGNER_WIDGET_EVENTS}
        pinnedEvents={scope?.events ?? ['CLICK']}
        onChange={scope ? onChange : (actions) => onChange([...actions, ...partActions])}
        disabled={!projectId}
        pages={pages}
        popups={popups}
        scripts={scripts}
        tags={tags}
        writableTags={writableTags}
        watchableTags={watchableTags}
        onOpenCode={onOpenCode}
        languages={languagesQuery.data}
        screenWidgets={screenWidgets}
      />
      {screensQuery.isError && (
        <p role="alert" className="text-2xs text-destructive">
          {t('designer.properties.loadScreensError')}
        </p>
      )}
    </section>
  )
}
