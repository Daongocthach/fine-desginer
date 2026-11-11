import type { WidgetComponentProps } from '../types'
import { navigationBadgeText } from '../utils/control-widgets.utils'
import {
  findClickScreenAction,
  getWidgetActionName,
  WIDGET_ACTION_NAVIGATE_SCREEN,
} from '../utils/widget-actions.utils'
import { widgetText as text } from '../utils/widget-values.utils'
import { useNavigationSelection } from './useNavigationSelection'
import { useWidgetSampleMode } from './useWidgetSampleMode'

/** Target, active state, badge and click handler of a navigation/popup button. */
export function useNavigationButtonState({
  widget,
  onNavigate,
  values,
  runtime,
}: Pick<WidgetComponentProps, 'widget' | 'onNavigate' | 'values' | 'runtime'>) {
  const config = widget.config
  const popup = widget.type.toUpperCase() === 'POPUP_BUTTON'
  const targetScreenId = text(config.targetScreenId)
  // Runtime: the item picked last in its group. Wherever a screen is shown (runtime, preview, the designer's
  // master underlay): the one targeting that screen. Else the designed one.
  const navigation = useNavigationSelection()
  const groupId = widget.parentWidgetId ?? ''
  const clickAction = findClickScreenAction(widget.actions)
  const actionTarget =
    getWidgetActionName(clickAction) === WIDGET_ACTION_NAVIGATE_SCREEN ? clickAction?.target?.trim() : undefined
  const destination = targetScreenId || actionTarget
  const picked = runtime ? navigation?.selected[groupId] : undefined
  const isActive =
    picked !== undefined
      ? picked === widget.id
      : !popup && destination && navigation?.screenId
        ? destination === navigation.screenId
        : config.active === true

  // Badge value handling (bound tag or config)
  const sampleAllowed = useWidgetSampleMode(runtime)
  const badgeVal =
    values?.badge !== undefined
      ? values.badge
      : config.badge !== undefined
        ? config.badge
        : sampleAllowed
          ? config.sampleBadge
          : undefined
  const badgeText = navigationBadgeText(badgeVal, config.hideZeroBadge)

  const onClick = () => {
    if (runtime && !popup) navigation?.select(groupId, widget.id)
    if (targetScreenId) onNavigate?.(targetScreenId)
  }

  return { popup, targetScreenId, isActive, badgeText, onClick }
}
