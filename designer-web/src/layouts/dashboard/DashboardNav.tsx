import type { ComponentType } from 'react'
import { NavLink, useMatch } from 'react-router-dom'
import { CircleUserRound, LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { ROUTES } from '@/constants/routes'
import { cn } from '@/utils/cn'
import { useDashboardNavSections, type DashboardNavItem } from './useDashboardNavSections'

const ICON_SIZE = 18

/** One sidebar row (Stitch "Fine Designer": 34px tall, 13px medium text, blue tint when active). */
function navItemClassName(collapsed: boolean, active = false) {
  return cn(
    'flex h-[34px] w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-pj-body font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
    collapsed && 'md:justify-center md:px-0',
    active
      ? 'bg-primary/10 text-primary'
      : 'text-foreground/70 hover:bg-accent hover:text-foreground dark:text-muted-foreground dark:hover:text-foreground',
  )
}

interface NavItemProps {
  item: DashboardNavItem
  collapsed: boolean
  onNavigate: () => void
}

function NavItem({ item: { to, icon: Icon, label }, collapsed, onNavigate }: NavItemProps) {
  // Computed here, not via NavLink's className callback: the tooltip trigger (Radix Slot)
  // joins className values as strings, which turned the callback into garbage when collapsed.
  const isActive = Boolean(useMatch({ path: to, end: false }))
  return (
    <SimpleTooltip content={collapsed ? label : undefined} side="right">
      <NavLink to={to} onClick={onNavigate} className={navItemClassName(collapsed, isActive)}>
        <Icon size={ICON_SIZE} className="shrink-0" />
        <span className={cn('truncate', collapsed && 'md:sr-only')}>{label}</span>
      </NavLink>
    </SimpleTooltip>
  )
}

interface NavButtonProps {
  icon: ComponentType<{ size?: number; className?: string }>
  label: string
  collapsed: boolean
  onClick: () => void
}

function NavButton({ icon: Icon, label, collapsed, onClick }: NavButtonProps) {
  return (
    <SimpleTooltip content={collapsed ? label : undefined} side="right">
      <Button
        type="button"
        variant="ghost"
        onClick={onClick}
        className={cn(navItemClassName(collapsed), 'justify-start [&_svg]:size-auto', collapsed && 'md:justify-center')}
      >
        <Icon size={ICON_SIZE} className="shrink-0" />
        <span className={cn('truncate', collapsed && 'md:sr-only')}>{label}</span>
      </Button>
    </SimpleTooltip>
  )
}

interface DashboardNavProps {
  collapsed?: boolean
  onNavigate: () => void
  onLogout: () => void
}

/**
 * Sidebar navigation: one flat list (pages the user may open, then Account and Settings; Sign out pinned to the bottom).
 * `collapsed` turns it into an icon rail on desktop.
 */
export function DashboardNav({ collapsed = false, onNavigate, onLogout }: DashboardNavProps) {
  const { t } = useTranslation()
  const items = useDashboardNavSections().flatMap((section) => section.items)
  const pages = items.filter((item) => item.to !== ROUTES.settings)
  const settings = items.find((item) => item.to === ROUTES.settings)
  const account: DashboardNavItem = { to: ROUTES.profile, icon: CircleUserRound, label: t('nav.account') }

  return (
    <nav className="flex flex-1 flex-col gap-1" aria-label={t('nav.main')}>
      {pages.map((item) => (
        <NavItem key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
      ))}
      <NavItem item={account} collapsed={collapsed} onNavigate={onNavigate} />
      {settings && <NavItem item={settings} collapsed={collapsed} onNavigate={onNavigate} />}
      {/* Sign out sits at the very bottom of the sidebar, just above the version info */}
      <div className="mt-auto pt-2">
        <NavButton
          icon={LogOut}
          label={t('common.logout')}
          collapsed={collapsed}
          onClick={() => {
            onNavigate()
            onLogout()
          }}
        />
      </div>
    </nav>
  )
}
