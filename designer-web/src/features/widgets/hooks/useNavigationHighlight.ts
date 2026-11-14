import type { WidgetComponentProps } from '../types'
import { navigationBadgeText } from '../utils/control-widgets.utils'
import {
  findClickScreenAction,
  getWidgetActionName,
  WIDGET_ACTION_NAVIGATE_SCREEN,
} from '../utils/widget-actions.utils'
import { useNavigationSelection } from './useNavigationSelection'
import { useWidgetSampleMode } from './useWidgetSampleMode'

type StateProps = Pick<WidgetComponentProps, 'widget' | 'values' | 'runtime'>

/** Screen a widget's CLICK action `NAVIGATE_SCREEN` points at, if any. */
export function clickNavigateTarget(widget: StateProps['widget']): string | undefined {
  const clickAction = findClickScreenAction(widget.actions)
  return getWidgetActionName(clickAction) === WIDGET_ACTION_NAVIGATE_SCREEN ? clickAction?.target?.trim() : undefined
}

/**
 * Runtime: the item picked last in its group. Wherever a screen is shown (runtime, preview, the designer's
 * master underlay): the one targeting that screen. Else `fallback`.
 * `matchScreen` is false for buttons that open popups (they never mark the current screen).
 */
export function useNavigationActive(
  { widget, runtime }: Pick<StateProps, 'widget' | 'runtime'>,
  destination: string | undefined,
  matchScreen: boolean,
  fallback: boolean,
) {
  const navigation = useNavigationSelection()
  const groupId = widget.parentWidgetId ?? ''
  const picked = runtime ? navigation?.selected[groupId] : undefined
  const isActive =
    picked !== undefined
      ? picked === widget.id
      : matchScreen && destination && navigation?.screenId
        ? destination === navigation.screenId
        : fallback
  const select = () => {
    if (runtime) navigation?.select(groupId, widget.id)
  }
  return { isActive, select }
}

/** Badge text of a widget (bound tag, else config; sample value only outside the runtime). */
export function useWidgetBadgeText({ widget, values, runtime }: StateProps): string | null {
  const config = widget.config
  const sampleAllowed = useWidgetSampleMode(runtime)
  const badgeVal =
    values?.badge !== undefined
      ? values.badge
      : config.badge !== undefined
        ? config.badge
        : sampleAllowed
          ? config.sampleBadge
          : undefined
  return navigationBadgeText(badgeVal, config.hideZeroBadge)
}
