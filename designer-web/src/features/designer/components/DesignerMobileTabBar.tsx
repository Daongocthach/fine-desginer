import { useTranslation } from 'react-i18next'
import { Ellipsis, Layers, Monitor, Plus, SlidersHorizontal, type LucideIcon } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Toggle } from '@/common/components/ui/toggle'
import { cn } from '@/utils/cn'
import { PROJECT_NAV_ITEMS, type ProjectNavItemId } from '../constants/project-nav.constants'

export type DesignerMobileTab = 'screens' | 'insert' | 'properties' | 'layers' | 'more'

/** Project destinations with a tab of their own; the rest go in the "More" menu. */
const TABBED_NAV_ITEMS: readonly ProjectNavItemId[] = ['screens', 'widgets', 'components', 'templates']
const MORE_NAV_ITEMS = PROJECT_NAV_ITEMS.filter((item) => !TABBED_NAV_ITEMS.includes(item.id))

const TABS: { id: Exclude<DesignerMobileTab, 'more'>; icon: LucideIcon; labelKey: string }[] = [
  { id: 'screens', icon: Monitor, labelKey: 'designer.mobile.tabs.screens' },
  { id: 'insert', icon: Plus, labelKey: 'designer.mobile.tabs.insert' },
  { id: 'properties', icon: SlidersHorizontal, labelKey: 'designer.mobile.tabs.properties' },
  { id: 'layers', icon: Layers, labelKey: 'designer.mobile.tabs.layers' },
]

function TabContent({ icon: Icon, label, active }: { icon: LucideIcon; label: string; active: boolean }) {
  return (
    <>
      <Icon size={20} aria-hidden="true" className={active ? 'text-primary' : 'text-muted-foreground'} />
      <span className={cn('text-2xs font-medium leading-none', active ? 'text-primary' : 'text-muted-foreground')}>
        {label}
      </span>
    </>
  )
}

/**
 * Bottom navigation of the designer on phones. Each tab opens its panel in the
 * bottom sheet; tapping the open tab again closes it. "More" lists the other
 * project destinations.
 */
export function DesignerMobileTabBar({
  active,
  hasSelection,
  onSelect,
  onSelectMore,
}: {
  active: DesignerMobileTab | null
  /** Marks the properties tab while a widget is selected. */
  hasSelection: boolean
  onSelect: (tab: Exclude<DesignerMobileTab, 'more'>) => void
  onSelectMore: (id: ProjectNavItemId) => void
}) {
  const { t } = useTranslation()
  // The icon and label carry the active colour; the tab itself keeps a transparent background.
  const tabClassName = 'relative h-14 min-w-0 flex-1 flex-col gap-1 px-1 data-[state=on]:bg-transparent'

  return (
    <nav
      aria-label={t('designer.mobile.tabBarAria')}
      className="z-50 flex shrink-0 border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom,0px)] shadow-[0_-1px_3px_rgb(0_0_0/0.06)]"
    >
      {TABS.map((tab) => (
        <Toggle
          key={tab.id}
          className={tabClassName}
          pressed={active === tab.id}
          onPressedChange={() => onSelect(tab.id)}
        >
          <TabContent icon={tab.icon} label={t(tab.labelKey)} active={active === tab.id} />
          {tab.id === 'properties' && hasSelection && (
            <>
              <span
                className="absolute top-2 left-[calc(50%+0.5rem)] h-2 w-2 rounded-full bg-primary"
                aria-hidden="true"
              />
              <span className="sr-only">{t('designer.mobile.selectionBadge')}</span>
            </>
          )}
        </Toggle>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Toggle className={tabClassName} pressed={active === 'more'}>
            <TabContent icon={Ellipsis} label={t('designer.mobile.tabs.more')} active={active === 'more'} />
          </Toggle>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="end" className="w-56 p-1.5">
          {MORE_NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <DropdownMenuItem
                key={item.id}
                onClick={() => onSelectMore(item.id)}
                className="flex cursor-pointer items-center gap-2.5 px-2.5 py-2.5 text-sm"
              >
                <Icon size={16} className="text-muted-foreground" aria-hidden="true" />
                <span>{t(item.menuLabelKey)}</span>
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  )
}
