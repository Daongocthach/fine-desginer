import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Layers3, PanelRightClose, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { DesignerLayersPanel } from './DesignerLayersPanel'

type RightSidebarTab = 'design' | 'layers'

export function DesignerRightSidebar({ designPanel, onClose }: { designPanel: ReactNode; onClose: () => void }) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<RightSidebarTab>('design')
  const tabs: Array<{ id: RightSidebarTab; label: string; icon: typeof Layers3 }> = [
    { id: 'design', label: t('designer.rightSidebar.design'), icon: SlidersHorizontal },
    { id: 'layers', label: t('designer.rightSidebar.layers'), icon: Layers3 },
  ]
  return (
    <aside className="flex h-full w-full flex-col border-l border-border bg-background">
      <div role="tablist" className="flex h-11 shrink-0 items-center border-b border-border bg-muted/40 px-1">
        {tabs.map(({ id, label, icon: Icon }) => (
          <Button
            key={id}
            type="button"
            role="tab"
            variant="ghost"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              'h-full flex-1 gap-1.5 rounded-none border-b-2 text-xs font-semibold',
              tab === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground',
            )}
          >
            <Icon size={13} />
            {label}
          </Button>
        ))}
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onClose}
          className="text-muted-foreground"
          aria-label={t('designer.rightSidebar.close')}
          title={t('designer.rightSidebar.close')}
        >
          <PanelRightClose size={15} />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">{tab === 'design' ? designPanel : <DesignerLayersPanel />}</div>
    </aside>
  )
}
