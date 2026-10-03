import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity, Layers3, PanelRightClose, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { InspectorSectionsContext, useInspectorSectionsState } from '../hooks/useInspectorSections'
import type { InspectorTab, RightSidebarTab } from '../types'
import { DesignerLayersPanel } from './DesignerLayersPanel'

const TAB_ICONS = { design: SlidersHorizontal, operation: Activity, layers: Layers3 } as const
const TAB_ORDER: RightSidebarTab[] = ['design', 'operation', 'layers']

/**
 * Right sidebar: Design | Operation | Layers. It owns the active tab and the
 * open/closed state of the inspector groups. Both live as long as the
 * `DesignerProvider` of the screen (the sidebar is only hidden when closed),
 * so changing the selection, switching tabs or reopening the sidebar keeps
 * them; another screen starts over.
 */
export function DesignerRightSidebar({
  renderInspector,
  onClose,
}: {
  /** Content of the Design and Operation tabs for the current selection. */
  renderInspector: (tab: InspectorTab) => ReactNode
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<RightSidebarTab>('design')
  const sections = useInspectorSectionsState()
  const labels: Record<RightSidebarTab, string> = {
    design: t('designer.rightSidebar.design'),
    operation: t('designer.rightSidebar.operation'),
    layers: t('designer.rightSidebar.layers'),
  }
  return (
    <aside className="flex h-full w-full flex-col border-l border-border bg-background">
      <InspectorSectionsContext.Provider value={sections}>
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as RightSidebarTab)}
          className="min-h-0 flex-1 overflow-hidden"
        >
          <div className="@container flex h-11 shrink-0 items-center gap-1 border-b border-border bg-muted/40 pl-1 pr-1.5">
            <TabsList aria-label={t('designer.rightSidebar.tabsLabel')} className="h-full min-w-0 flex-1">
              {TAB_ORDER.map((id) => {
                const Icon = TAB_ICONS[id]
                return (
                  <TabsTrigger
                    key={id}
                    value={id}
                    title={labels[id]}
                    className="h-full min-w-0 flex-1 gap-1.5 border-b-2 px-1 text-xs font-semibold data-[state=active]:border-primary data-[state=active]:text-primary data-[state=inactive]:border-transparent data-[state=inactive]:text-muted-foreground data-[state=inactive]:hover:text-foreground"
                  >
                    <Icon size={13} aria-hidden="true" className="hidden @[17rem]:inline" />
                    <span className="truncate">{labels[id]}</span>
                  </TabsTrigger>
                )
              })}
            </TabsList>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={onClose}
              className="shrink-0 text-muted-foreground"
              aria-label={t('designer.rightSidebar.close')}
              title={t('designer.rightSidebar.close')}
            >
              <PanelRightClose size={15} />
            </Button>
          </div>
          <TabsContent value="design" className="min-h-0 flex-1 overflow-hidden">
            {renderInspector('design')}
          </TabsContent>
          <TabsContent value="operation" className="min-h-0 flex-1 overflow-hidden">
            {renderInspector('operation')}
          </TabsContent>
          <TabsContent value="layers" className="min-h-0 flex-1 overflow-hidden">
            <DesignerLayersPanel />
          </TabsContent>
        </Tabs>
      </InspectorSectionsContext.Provider>
    </aside>
  )
}
