import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { PanelRightClose } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { FOCUS_TEXT_TEMPLATE_EVENT } from '../constants/text-template.constants'
import { FOCUS_CHART_SERIES_EVENT } from '@/features/widgets/utils/chart-series.utils'
import { FOCUS_MODEL_PART_EVENT } from '@/features/widgets/utils/model-3d.utils'
import { InspectorSectionsContext, useInspectorSectionsState } from '../hooks/useInspectorSections'
import { InspectorScrollContext } from '../hooks/useInspectorScroll'
import { selectSelectedWidget } from '../stores/designer.selectors'
import { useDesignerStore } from '../stores/designer.store'
import type { InspectorTab, RightSidebarTab } from '../types'
import { DesignerLayersPanel } from './DesignerLayersPanel'
import { InspectorSelectionHeader } from './inspector/InspectorSelectionHeader'

const TAB_ORDER: RightSidebarTab[] = ['design', 'operation', 'layers']

/**
 * Right sidebar: Design | Operation | Layers. It owns the active tab and the
 * open/closed state of the inspector groups. Both live as long as the
 * `DesignerProvider` of the screen (the sidebar is only hidden when closed),
 * so changing the selection, switching tabs or reopening the sidebar keeps
 * them; another screen starts over. Pass `tab`/`onTabChange` to control the
 * tab from outside (the phone tab bar opens Layers directly).
 */
export function DesignerRightSidebar({
  renderInspector,
  onClose,
  onZoomToWidget,
  tab: tabProp,
  onTabChange,
}: {
  /** Content of the Design and Operation tabs for the current selection. */
  renderInspector: (tab: InspectorTab) => ReactNode
  onClose: () => void
  onZoomToWidget?: (widgetId: string) => void
  tab?: RightSidebarTab
  onTabChange?: (tab: RightSidebarTab) => void
}) {
  const { t } = useTranslation()
  const [ownTab, setOwnTab] = useState<RightSidebarTab>('design')
  const tab = tabProp ?? ownTab
  const setTab = onTabChange ?? setOwnTab
  const selectedWidget = useDesignerStore(selectSelectedWidget)
  const isTableWidget = selectedWidget?.type.toUpperCase() === 'TAG_TABLE'
  const tabOrder = isTableWidget ? TAB_ORDER.filter((id) => id !== 'operation') : TAB_ORDER
  const effectiveTab = isTableWidget && tab === 'operation' ? 'design' : tab

  useEffect(() => {
    const handleFocusTemplate = () => {
      setTab('design')
    }
    window.addEventListener(FOCUS_TEXT_TEMPLATE_EVENT, handleFocusTemplate)
    window.addEventListener(FOCUS_CHART_SERIES_EVENT, handleFocusTemplate)
    // A part clicked on a 3D model: its joint and tags are on the Data tab.
    const handleFocusPart = () => setTab('operation')
    window.addEventListener(FOCUS_MODEL_PART_EVENT, handleFocusPart)
    return () => {
      window.removeEventListener(FOCUS_MODEL_PART_EVENT, handleFocusPart)
      window.removeEventListener(FOCUS_TEXT_TEMPLATE_EVENT, handleFocusTemplate)
      window.removeEventListener(FOCUS_CHART_SERIES_EVENT, handleFocusTemplate)
    }
  }, [setTab])
  const sections = useInspectorSectionsState()
  const [scrollPositions] = useState(() => new Map<string, number>())
  const labels: Record<RightSidebarTab, string> = {
    design: t('designer.rightSidebar.design'),
    operation: t('designer.rightSidebar.operation'),
    layers: t('designer.rightSidebar.layers'),
  }
  return (
    <aside className="relative flex h-full w-full flex-col border-l border-border bg-background">
      <SimpleTooltip content={t('designer.rightSidebar.close')}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="absolute right-full top-1 z-30 h-9 w-7 max-md:hidden rounded-none rounded-l-md border border-r-0 border-border bg-background/95 text-muted-foreground transition-all hover:w-8 hover:bg-accent hover:text-foreground"
          aria-label={t('designer.rightSidebar.close')}
        >
          <PanelRightClose size={15} />
        </Button>
      </SimpleTooltip>
      <InspectorScrollContext.Provider value={scrollPositions}>
        <InspectorSectionsContext.Provider value={sections}>
          <Tabs
            value={effectiveTab}
            onValueChange={(value) => setTab(value as RightSidebarTab)}
            className="min-h-0 flex-1 overflow-hidden flex flex-col"
          >
            <div className="flex h-12 shrink-0 items-center border-b border-border bg-card px-2">
              <TabsList
                aria-label={t('designer.rightSidebar.tabsLabel')}
                className={cn(
                  'grid h-full w-full p-0 bg-transparent rounded-none',
                  tabOrder.length === 2 ? 'grid-cols-2' : 'grid-cols-3',
                )}
              >
                {tabOrder.map((id) => (
                  <TabsTrigger
                    key={id}
                    value={id}
                    className="relative h-full w-full rounded-none border-b-2 border-transparent px-2 py-0 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:font-semibold data-[state=active]:shadow-none bg-transparent"
                  >
                    {labels[id]}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            <TabsContent value="design" className="min-h-0 flex-1 overflow-hidden mt-0 flex flex-col">
              <InspectorSelectionHeader onSwitchTab={(targetTab) => setTab(targetTab)} />
              <div className="min-h-0 flex-1 overflow-hidden">{renderInspector('design')}</div>
            </TabsContent>
            {tabOrder.includes('operation') && (
              <TabsContent value="operation" className="min-h-0 flex-1 overflow-hidden mt-0">
                {renderInspector('operation')}
              </TabsContent>
            )}
            <TabsContent value="layers" className="min-h-0 flex-1 overflow-hidden mt-0">
              <DesignerLayersPanel onZoomToWidget={onZoomToWidget} />
            </TabsContent>
          </Tabs>
        </InspectorSectionsContext.Provider>
      </InspectorScrollContext.Provider>
    </aside>
  )
}
