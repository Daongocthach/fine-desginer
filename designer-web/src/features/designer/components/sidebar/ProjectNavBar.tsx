import { ChevronLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { FineLogo } from '@/common/components/FineLogo'
import { Button } from '@/common/components/ui/button'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { ROUTES } from '@/constants/routes'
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
  'relative size-11 shrink-0 rounded-lg p-0 text-primary-foreground transition-colors duration-150 hover:bg-primary-foreground/15 hover:text-primary-foreground dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground'

/**
 * Brand-coloured activity bar (Zalo-style) in light mode and elevated dark rail in dark mode, running the full height
 * with the logo on top and the sidebar collapse/expand toggle at the bottom. Picking the open item again collapses the sidebar.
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
            // Like Zalo in light mode (darker tile on brand bar); in dark mode only the active tile uses primary.
            'aria-pressed:bg-black/20 aria-pressed:text-primary-foreground aria-pressed:hover:bg-black/20 aria-pressed:hover:text-primary-foreground dark:aria-pressed:bg-primary dark:aria-pressed:text-primary-foreground dark:aria-pressed:hover:bg-primary-hover dark:aria-pressed:hover:text-primary-foreground',
          )}
        >
          <Icon size={24} strokeWidth={1.75} aria-hidden="true" />
        </Toggle>
      </SimpleTooltip>
    )
  }
  const toggleLabel = sidebarOpen ? t('designer.sidebar.collapseSidebar') : t('designer.sidebar.expandSidebar')

  return (
    <div className="relative z-40 flex w-14 shrink-0 flex-col items-center bg-primary pb-2 pt-[env(safe-area-inset-top,0px)] text-primary-foreground dark:border-r dark:border-border dark:bg-muted dark:text-muted-foreground">
      <div className="flex h-14 w-full shrink-0 items-center justify-center">
        <SimpleTooltip content={t('designerHeader.backToProjects')} side="right">
          <Link
            to={ROUTES.projects}
            aria-label={t('designerHeader.backToProjects')}
            className="flex size-10 items-center justify-center rounded-full bg-primary-foreground shadow-sm ring-2 ring-primary-foreground/30 outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-primary-foreground dark:bg-accent dark:shadow-none dark:ring-1 dark:ring-border dark:focus-visible:ring-ring"
          >
            <FineLogo size={26} />
          </Link>
        </SimpleTooltip>
      </div>
      <nav
        className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none]"
        aria-label={t('designer.sidebar.projectTabsAria')}
        aria-orientation="vertical"
      >
        {MAIN_ITEMS.map(renderItem)}
      </nav>

      <div className="mt-1 flex w-full shrink-0 flex-col items-center gap-1 pt-2">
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
              size={22}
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
