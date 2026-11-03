import type { ReactNode } from 'react'
import { InspectorStackedLabels } from './inspector-label-layout'
import './widget-inspector.css'

/** Class of the selection header above the tabs, so it shares the inspector tokens. */
export const WIDGET_INSPECTOR_HEADER_CLASS = 'widget-inspector-header'

/**
 * Shared look of the Design tab of every widget: local colour tokens, field
 * sizes, labels above their controls and flat sections (`InspectorFlatSection`)
 * with the rarely used groups collapsible below them.
 */
export function WidgetInspectorStyle({ children }: { children: ReactNode }) {
  return (
    <InspectorStackedLabels.Provider value>
      <div className="widget-inspector">{children}</div>
    </InspectorStackedLabels.Provider>
  )
}
