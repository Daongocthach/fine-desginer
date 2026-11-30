import { ChevronLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { PROJECT_NAV_ITEMS, type ProjectNavItemDef, type ProjectNavItemId } from '../../constants/project-nav.constants'

/** Pinned to the bottom of the bar, like VS Code's manage gear. */
const BOTTOM_ITEM_IDS: readonly ProjectNavItemId[] = ['settings']
const MAIN_ITEMS = PROJECT_NAV_ITEMS.filter((item) => !BOTTOM_ITEM_IDS.includes(item.id))
const BOTTOM_ITEMS = PROJECT_NAV_ITEMS.filter((item) => BOTTOM_ITEM_IDS.includes(item.id))

export interface ProjectNavBarProps {
  isItemActive: (id: ProjectNavItemId) => boolean
  onSelect: (id: ProjectNavItemId) => void
  sidebarOpen: boolean
  onToggleSidebar: () => void
}

const ITEM_CLASS =
  'relative size-10 shrink-0 rounded-md p-0 text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground'

/**
 * VS Code-style activity bar: a vertical icon strip on the left edge, with the sidebar
 * collapse/expand toggle at the bottom. Picking the open item again also collapses the sidebar.
 */
export function ProjectNavBar({ isItemActive, onSelect, sidebarOpen, onToggleSidebar }: ProjectNavBarProps) {
  const { t } = useTranslation()
  const renderItem = (item: ProjectNavItemDef) => {
    const active = isItemActive(item.id)
    const Icon = item.icon
    return (
      <SimpleTooltip key={item.id} content={t(item.labelKey)} side="right">
        <Toggle
          pressed={active}
          onPressedChange={() => onSelect(item.id)}
          aria-label={t(item.menuLabelKey)}
          className={cn(
            ITEM_CLASS,
            "before:absolute before:-left-1 before:inset-y-2 before:w-0.5 before:rounded-full before:content-[''] before:transition-colors",
            'aria-pressed:bg-primary/10 aria-pressed:text-primary aria-pressed:before:bg-primary aria-pressed:hover:bg-primary/10 aria-pressed:hover:text-primary',
          )}
        >
          <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
        </Toggle>
      </SimpleTooltip>
    )
  }
  const toggleLabel = sidebarOpen ? t('designer.sidebar.collapseSidebar') : t('designer.sidebar.expandSidebar')

  return (
    <div className="relative z-40 flex w-12 shrink-0 flex-col items-center border-r border-border bg-card py-2">
      <nav
        className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none]"
        aria-label={t('designer.sidebar.projectTabsAria')}
        aria-orientation="vertical"
      >
        {MAIN_ITEMS.map(renderItem)}
      </nav>

      <div className="mt-1 flex w-full shrink-0 flex-col items-center gap-1 border-t border-border pt-2">
        {BOTTOM_ITEMS.map(renderItem)}
        <SimpleTooltip content={toggleLabel} side="right">
          <Button
            type="button"
            variant="ghost"
            onClick={onToggleSidebar}
            aria-label={toggleLabel}
            aria-expanded={sidebarOpen}
            className={cn(ITEM_CLASS, 'active:scale-100')}
          >
            <ChevronLeft
              size={18}
              strokeWidth={2}
              aria-hidden="true"
              className={cn('transition-transform duration-200', !sidebarOpen && 'rotate-180')}
            />
          </Button>
        </SimpleTooltip>
      </div>
    </div>
  )
}
