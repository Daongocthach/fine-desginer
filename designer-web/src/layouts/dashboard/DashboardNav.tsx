import { NavLink, useMatch } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Separator } from '@/common/components/ui/separator'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { useDashboardNavSections, type DashboardNavItem } from './useDashboardNavSections'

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
      <NavLink
        to={to}
        onClick={onNavigate}
        className={cn(
          'flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
          collapsed && 'md:justify-center md:px-0',
          isActive
            ? 'bg-accent text-foreground [&>svg]:text-foreground'
            : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
        )}
      >
        <Icon size={16} className="shrink-0" />
        <span className={cn('truncate', collapsed && 'md:sr-only')}>{label}</span>
      </NavLink>
    </SimpleTooltip>
  )
}

/** Sidebar navigation; `collapsed` turns it into an icon rail on desktop. */
export function DashboardNav({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate: () => void }) {
  const { t } = useTranslation()
  const sections = useDashboardNavSections()

  return (
    <nav className={cn('flex-1 space-y-4 px-2 py-3', collapsed && 'md:space-y-2')} aria-label={t('nav.main')}>
      {sections.map((section, index) => (
        <div key={section.title}>
          <div className={cn('mb-1 px-2.5 text-2xs font-medium text-muted-foreground', collapsed && 'md:sr-only')}>
            {section.title}
          </div>
          {collapsed && index > 0 && <Separator className="mx-2 mb-2 hidden w-auto md:block" aria-hidden="true" />}
          <div className="space-y-0.5">
            {section.items.map((item) => (
              <NavItem key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      ))}
    </nav>
  )
}
