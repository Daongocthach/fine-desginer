import { useTranslation } from 'react-i18next'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useProjectScreens } from '@/features/screens/use-screens'
import type { DesignerWidget, WidgetAction } from '../designer.types'
import {
  findClickScreenAction,
  getWidgetActionName,
  isClickScreenAction,
  WIDGET_ACTION_CLOSE_POPUP,
  WIDGET_ACTION_NAVIGATE_SCREEN,
  WIDGET_ACTION_OPEN_POPUP,
  WIDGET_EVENT_CLICK,
} from '../widget-actions'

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

export default function WidgetActionsPanel({ projectId, widget, widgets, onChange }: WidgetActionsPanelProps) {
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
        {t('designer.properties.actions', 'Hành động')}
      </h3>

      <label className="block space-y-1.5">
        <span className="font-medium text-slate-600 dark:text-slate-400">
          {t('designer.properties.onClick', 'Khi nhấp chuột (On click)')}
        </span>
        <Select value={selectedActionType} onValueChange={setActionType} disabled={!projectId}>
          <SelectTrigger className="h-9 rounded-md border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white">
            <SelectValue placeholder="Chọn loại hành động" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_ACTION}>{t('designer.properties.noAction', 'Không thực hiện')}</SelectItem>
            <SelectGroup>
              <SelectLabel>Điều hướng</SelectLabel>
              <SelectItem value={OPEN_VIEW} disabled={screensQuery.isLoading || pages.length === 0}>
                Open View — Mở màn hình
              </SelectItem>
            </SelectGroup>
            <SelectGroup>
              <SelectLabel>Popup</SelectLabel>
              <SelectItem value={OPEN_POPUP} disabled={!popups.some((popup) => popup.id !== widget.id)}>
                Open Popup — Mở popup
              </SelectItem>
              <SelectItem value={CLOSE_POPUP}>Close Popup — Đóng popup hiện tại</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </label>

      {selectedActionType === OPEN_VIEW && (
        <label className="block space-y-1.5">
          <span className="font-medium text-slate-600 dark:text-slate-400">View đích</span>
          <Select value={clickAction?.target ?? ''} onValueChange={setTarget} disabled={screensQuery.isLoading}>
            <SelectTrigger className="h-9 rounded-md border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white">
              <SelectValue placeholder="Chọn màn hình cần mở" />
            </SelectTrigger>
            <SelectContent>
              {pages.map((screen) => (
                <SelectItem key={screen.id} value={screen.id}>
                  {screen.name}
                  {screen.id === widget.screenId ? ' (hiện tại)' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      )}

      {selectedActionType === OPEN_POPUP && (
        <label className="block space-y-1.5">
          <span className="font-medium text-slate-600 dark:text-slate-400">Popup đích</span>
          <Select value={clickAction?.target ?? ''} onValueChange={setTarget}>
            <SelectTrigger className="h-9 rounded-md border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white">
              <SelectValue placeholder="Chọn popup cần mở" />
            </SelectTrigger>
            <SelectContent>
              {popups.map((popup) => (
                <SelectItem key={popup.id} value={popup.id} disabled={popup.id === widget.id}>
                  {popup.name || (typeof popup.config.title === 'string' ? popup.config.title : popup.id)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      )}

      {selectedActionType === OPEN_POPUP && popups.length === 0 && (
        <p className="text-[11px] text-muted-foreground">Hãy kéo một Popup từ thư viện widget vào màn hình trước.</p>
      )}
      {screensQuery.isError && (
        <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">
          {t('designer.properties.loadScreensError', 'Không thể tải danh sách màn hình.')}
        </p>
      )}
    </section>
  )
}
