import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { PanelRightClose } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { InspectorSectionsContext, useInspectorSectionsState } from '../hooks/useInspectorSections'
import type { InspectorTab, RightSidebarTab } from '../types'
import { DesignerLayersPanel } from './DesignerLayersPanel'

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
    <aside className="relative flex h-full w-full flex-col border-l border-border bg-background">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onClose}
        className="absolute right-full top-1 z-30 h-9 w-7 rounded-none rounded-l-md border border-r-0 border-border bg-background/95 text-muted-foreground shadow-md transition-all hover:w-8 hover:bg-accent hover:text-foreground"
        aria-label={t('designer.rightSidebar.close')}
        title={t('designer.rightSidebar.close')}
      >
        <PanelRightClose size={15} />
      </Button>
      <InspectorSectionsContext.Provider value={sections}>
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as RightSidebarTab)}
          className="min-h-0 flex-1 overflow-hidden"
        >
          <div className="@container flex h-11 shrink-0 items-center border-b border-border bg-muted/40 px-1">
            <TabsList aria-label={t('designer.rightSidebar.tabsLabel')} className="h-full min-w-0 flex-1">
              {TAB_ORDER.map((id) => (
                <TabsTrigger
                  key={id}
                  value={id}
                  title={labels[id]}
                  className="h-full min-w-0 flex-1 border-b-2 px-1 py-0.5 text-[11px] font-semibold leading-tight whitespace-normal break-words text-center data-[state=active]:border-primary data-[state=active]:text-primary data-[state=inactive]:border-transparent data-[state=inactive]:text-muted-foreground data-[state=inactive]:hover:text-foreground"
                >
                  <span className="break-words text-center leading-tight [word-break:break-word]">{labels[id]}</span>
                </TabsTrigger>
              ))}
            </TabsList>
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
