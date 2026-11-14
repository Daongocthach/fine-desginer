import type { WidgetComponentProps } from '../types'
import { widgetText as text } from '../utils/widget-values.utils'
import { clickNavigateTarget, useNavigationActive, useWidgetBadgeText } from './useNavigationHighlight'

/** Target, active state, badge and click handler of a navigation/popup button. */
export function useNavigationButtonState({
  widget,
  onNavigate,
  values,
  runtime,
}: Pick<WidgetComponentProps, 'widget' | 'onNavigate' | 'values' | 'runtime'>) {
  const config = widget.config
  const targetScreenId = text(config.targetScreenId)
  const destination = targetScreenId || clickNavigateTarget(widget)
  const { isActive, select } = useNavigationActive({ widget, runtime }, destination, true, config.active === true)
  const badgeText = useWidgetBadgeText({ widget, values, runtime })

  const onClick = () => {
    select()
    if (targetScreenId) onNavigate?.(targetScreenId)
  }

  return { targetScreenId, isActive, badgeText, onClick }
}
