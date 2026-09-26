import { useTranslation } from 'react-i18next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useProjectScreens } from '@/features/screens/use-screens'
import type { DesignerWidget, WidgetAction } from '../designer.types'
import {
  findClickNavigationAction,
  isClickNavigationAction,
  WIDGET_ACTION_NAVIGATE_SCREEN,
  WIDGET_EVENT_CLICK,
} from '../widget-actions'

const NO_ACTION = '__none__'

interface WidgetActionsPanelProps {
  projectId?: string
  widget: DesignerWidget
  onChange: (actions: WidgetAction[]) => void
}

export default function WidgetActionsPanel({ projectId, widget, onChange }: WidgetActionsPanelProps) {
  const { t } = useTranslation()
  const screensQuery = useProjectScreens(projectId)
  const navigationAction = findClickNavigationAction(widget.actions)
  const selectedTarget = navigationAction?.target || NO_ACTION

  function setNavigationTarget(target: string) {
    const otherActions = (widget.actions ?? []).filter((action) => !isClickNavigationAction(action))
    if (target === NO_ACTION) {
      onChange(otherActions)
      return
    }

    onChange([
      ...otherActions,
      {
        ...navigationAction,
        event: WIDGET_EVENT_CLICK,
        action: WIDGET_ACTION_NAVIGATE_SCREEN,
        type: undefined,
        target,
        config: navigationAction?.config ?? {},
      },
    ])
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
        <Select
          value={selectedTarget}
          onValueChange={setNavigationTarget}
          disabled={!projectId || screensQuery.isLoading}
        >
          <SelectTrigger className="h-9 rounded-md border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white">
            <SelectValue placeholder={t('designer.properties.selectTargetScreen', 'Chọn màn hình đích')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_ACTION}>{t('designer.properties.noAction', 'Không thực hiện')}</SelectItem>
            {(screensQuery.data ?? []).map((screen) => (
              <SelectItem key={screen.id} value={screen.id}>
                {t('designer.properties.navigateScreen', 'Chuyển đến: {{name}}', { name: screen.name })}
                {screen.id === widget.screenId
                  ? t('designer.properties.currentScreenSuffix', ' (màn hình hiện tại)')
                  : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      {screensQuery.isError && (
        <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">
          {t('designer.properties.loadScreensError', 'Không thể tải danh sách màn hình.')}
        </p>
      )}
    </section>
  )
}
