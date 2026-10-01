import { useTranslation } from 'react-i18next'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/common/components/ui/select'
import { useProjectScreens } from '@/features/screens/hooks'
import {
  findClickScreenAction,
  getWidgetActionName,
  isClickScreenAction,
  WIDGET_ACTION_CLOSE_POPUP,
  WIDGET_ACTION_NAVIGATE_SCREEN,
  WIDGET_ACTION_OPEN_POPUP,
  WIDGET_EVENT_CLICK,
} from '@/features/widgets/utils/widget-actions.utils'
import type { DesignerWidget, WidgetAction } from '@/features/widgets/types'

const NO_ACTION = 'none'
const OPEN_VIEW = 'open-view'
const OPEN_POPUP = 'open-popup'
const CLOSE_POPUP = 'close-popup'

interface WidgetActionsPanelProps {
  projectId?: string
  widget: DesignerWidget
  widgets: DesignerWidget[]
  onChange: (actions: WidgetAction[]) => void
}

export function WidgetActionsPanel({ projectId, widget, widgets, onChange }: WidgetActionsPanelProps) {
  const { t } = useTranslation()
  const screensQuery = useProjectScreens(projectId)
  const clickAction = findClickScreenAction(widget.actions)
  const actionName = getWidgetActionName(clickAction)
  const pages = (screensQuery.data ?? []).filter((screen) => screen.type === 'PAGE')
  const popups = widgets.filter((item) => item.type.toUpperCase() === 'POPUP')
  const selectedActionType =
    actionName === WIDGET_ACTION_NAVIGATE_SCREEN
      ? OPEN_VIEW
      : actionName === WIDGET_ACTION_OPEN_POPUP
        ? OPEN_POPUP
        : actionName === WIDGET_ACTION_CLOSE_POPUP
          ? CLOSE_POPUP
          : NO_ACTION

  function replaceClickAction(action?: WidgetAction) {
    const otherActions = (widget.actions ?? []).filter((item) => !isClickScreenAction(item))
    onChange(action ? [...otherActions, action] : otherActions)
  }

  function createClickAction(action: string, target?: string): WidgetAction {
    return {
      ...clickAction,
      event: WIDGET_EVENT_CLICK,
      action,
      type: undefined,
      target,
      config: clickAction?.config ?? {},
    }
  }

  function setActionType(value: string) {
    if (value === NO_ACTION) {
      replaceClickAction()
      return
    }
    if (value === CLOSE_POPUP) {
      replaceClickAction(createClickAction(WIDGET_ACTION_CLOSE_POPUP))
      return
    }
    if (value === OPEN_VIEW) {
      const currentTarget = actionName === WIDGET_ACTION_NAVIGATE_SCREEN ? clickAction?.target : undefined
      const target = currentTarget || pages[0]?.id
      replaceClickAction(target ? createClickAction(WIDGET_ACTION_NAVIGATE_SCREEN, target) : undefined)
      return
    }
    const currentTarget = actionName === WIDGET_ACTION_OPEN_POPUP ? clickAction?.target : undefined
    const target = currentTarget || popups.find((popup) => popup.id !== widget.id)?.id
    replaceClickAction(target ? createClickAction(WIDGET_ACTION_OPEN_POPUP, target) : undefined)
  }

  function setTarget(target: string) {
    if (selectedActionType === OPEN_VIEW) {
      replaceClickAction(createClickAction(WIDGET_ACTION_NAVIGATE_SCREEN, target))
    } else if (selectedActionType === OPEN_POPUP) {
      replaceClickAction(createClickAction(WIDGET_ACTION_OPEN_POPUP, target))
    }
  }

  return (
    <section className="space-y-3">
      <h3 className="border-b border-slate-200 pb-2 font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-200">
        {t('designer.properties.actions')}
      </h3>

      <Select value={selectedActionType} onValueChange={setActionType} disabled={!projectId}>
        <SelectTrigger label={t('designer.properties.onClick')} className="h-8 text-xs">
          <SelectValue placeholder={t('designer.actionsPanel.selectActionType')} />
        </SelectTrigger>
        <SelectContent className="text-xs">
          <SelectItem value={NO_ACTION}>{t('designer.properties.noAction')}</SelectItem>
          <SelectGroup>
            <SelectLabel>{t('designer.actionsPanel.navigationGroup')}</SelectLabel>
            <SelectItem value={OPEN_VIEW} disabled={screensQuery.isLoading || pages.length === 0}>
              {t('designer.actionsPanel.openView')}
            </SelectItem>
          </SelectGroup>
          <SelectGroup>
            <SelectLabel>{t('designer.actionsPanel.popupGroup')}</SelectLabel>
            <SelectItem value={OPEN_POPUP} disabled={!popups.some((popup) => popup.id !== widget.id)}>
              {t('designer.actionsPanel.openPopup')}
            </SelectItem>
            <SelectItem value={CLOSE_POPUP}>{t('designer.actionsPanel.closePopup')}</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>

      {selectedActionType === OPEN_VIEW && (
        <Select value={clickAction?.target ?? ''} onValueChange={setTarget} disabled={screensQuery.isLoading}>
          <SelectTrigger label={t('designer.actionsPanel.targetView')} className="h-8 text-xs">
            <SelectValue placeholder={t('designer.properties.selectTargetScreen')} />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {pages.map((screen) => (
              <SelectItem key={screen.id} value={screen.id}>
                {screen.id === widget.screenId
                  ? t('designer.actionsPanel.currentScreenOption', { name: screen.name })
                  : screen.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {selectedActionType === OPEN_POPUP && (
        <Select value={clickAction?.target ?? ''} onValueChange={setTarget}>
          <SelectTrigger label={t('designer.actionsPanel.targetPopup')} className="h-8 text-xs">
            <SelectValue placeholder={t('designer.actionsPanel.selectTargetPopup')} />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {popups.map((popup) => (
              <SelectItem key={popup.id} value={popup.id} disabled={popup.id === widget.id}>
                {popup.name || (typeof popup.config.title === 'string' ? popup.config.title : popup.id)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {selectedActionType === OPEN_POPUP && popups.length === 0 && (
        <p className="text-[11px] text-muted-foreground">{t('designer.actionsPanel.noPopupsHint')}</p>
      )}
      {screensQuery.isError && (
        <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">
          {t('designer.properties.loadScreensError')}
        </p>
      )}
    </section>
  )
}
