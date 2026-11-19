import { useCallback, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FineLogo } from '@/common/components/FineLogo'
import { LanguageSwitcher } from '@/common/components/LanguageSwitcher'
import { ThemeToggleButton } from '@/common/components/ThemeToggleButton'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { ROUTES } from '@/constants/routes'
import { LogoutConfirmDialog } from '@/features/auth/components/LogoutConfirmDialog'
import { cn } from '@/utils/cn'
import { CommandPalette } from './dashboard/CommandPalette'
import { DashboardNav } from './dashboard/DashboardNav'
import { PageHeading } from './dashboard/PageHeading'
import { AppVersionInfo } from './dashboard/AppVersionInfo'
import { UserMenu } from './dashboard/UserMenu'
import { useCommandPaletteShortcut } from './dashboard/useCommandPaletteShortcut'
import { useSidebarCollapsed } from './dashboard/useSidebarCollapsed'

interface DashboardLayoutProps {
  title?: string
  subtitle?: ReactNode
  children: ReactNode
  action?: ReactNode
  /** Shown above the title, with `>` between levels. */
  breadcrumb?: string
  contentClassName?: string
}

const iconButtonClassName = 'text-muted-foreground hover:text-foreground'

function BrandName({ className }: { className?: string }) {
  return (
    <span className={cn('truncate text-lg font-semibold leading-none tracking-tight text-foreground', className)}>
      FineDesign
    </span>
  )
}

export function DashboardLayout({
  title,
  subtitle,
  children,
  action,
  breadcrumb,
  contentClassName,
}: DashboardLayoutProps) {
  const { t } = useTranslation()
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
  const [showLogoutAlert, setShowLogoutAlert] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const sidebar = useSidebarCollapsed()
  const closeMobileNav = () => setIsMobileNavOpen(false)
  const openPalette = useCallback(() => setPaletteOpen(true), [])
  useCommandPaletteShortcut(openPalette)

  return (
    <div className="h-screen h-[100dvh] max-h-[100dvh] bg-background text-foreground flex flex-col md:flex-row antialiased transition-colors overflow-hidden">
      {/* Mobile header bar */}
      <div className="md:hidden flex h-12 items-center justify-between px-4 bg-card border-b border-border sticky top-0 z-40 shrink-0">
        <Link to={ROUTES.projects} className="flex items-center gap-2">
          <FineLogo size={28} />
          <BrandName className="text-base" />
        </Link>
        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <ThemeToggleButton size="icon-sm" iconSize={16} className={iconButtonClassName} />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setIsMobileNavOpen((open) => !open)}
            aria-label={t('nav.toggleNavigation')}
            aria-expanded={isMobileNavOpen}
          >
            {isMobileNavOpen ? <X size={20} /> : <Menu size={20} />}
          </Button>
        </div>
      </div>

      {/* Sidebar: a full panel, or a 56px icon rail when collapsed on desktop */}
      <aside
        className={cn(
          'fixed md:sticky top-0 left-0 h-screen h-[100dvh] max-h-[100dvh] md:h-full w-60 bg-card border-r border-border flex flex-col justify-between z-30 transition-[transform,width] duration-200 md:translate-x-0',
          sidebar.collapsed && 'md:w-14',
          isMobileNavOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex flex-col flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          <div
            className={cn(
              'flex h-16 shrink-0 items-center pl-4 pr-12',
              sidebar.collapsed && 'md:justify-center md:px-0',
            )}
          >
            <Link
              to={ROUTES.projects}
              onClick={closeMobileNav}
              className={cn(
                'flex min-w-0 flex-1 items-center gap-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                sidebar.collapsed && 'md:flex-none md:justify-center',
              )}
            >
              <FineLogo size={34} className={cn(sidebar.collapsed && 'md:size-7!')} />
              <BrandName className={cn(sidebar.collapsed && 'md:hidden')} />
            </Link>
          </div>
          <DashboardNav collapsed={sidebar.collapsed} onNavigate={closeMobileNav} />
        </div>
        <UserMenu collapsed={sidebar.collapsed} onLogout={() => setShowLogoutAlert(true)} />
        <AppVersionInfo collapsed={sidebar.collapsed} />
        {/* Collapse handle pinned to the sidebar's right edge, so it never shifts the rail's icons */}
        <SimpleTooltip content={sidebar.collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')} side="right">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={sidebar.toggle}
            aria-label={sidebar.collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
            className={cn(
              'absolute top-[18px] z-10 hidden md:inline-flex',
              iconButtonClassName,
              sidebar.collapsed ? '-right-3 top-5 size-6 bg-card hover:bg-accent' : 'right-2',
            )}
          >
            {sidebar.collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </Button>
        </SimpleTooltip>
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-page">
        <header className="hidden md:flex h-12 px-4 border-b border-border bg-page sticky top-0 z-20 items-center gap-2 shrink-0">
          <div className="ml-auto flex items-center gap-1">
            <LanguageSwitcher />
            <ThemeToggleButton size="icon-sm" iconSize={16} className={iconButtonClassName} />
          </div>
        </header>

        <main
          className={cn(
            'flex-1 p-4 sm:p-5 md:p-6 [padding-bottom:max(1.5rem,calc(1rem+env(safe-area-inset-bottom,0px)))] overflow-y-auto flex flex-col min-h-0',
            contentClassName,
          )}
        >
          {title && <PageHeading title={title} subtitle={subtitle} breadcrumb={breadcrumb} action={action} />}
          {children}
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onLogout={() => setShowLogoutAlert(true)} />
      <LogoutConfirmDialog open={showLogoutAlert} onOpenChange={setShowLogoutAlert} />
    </div>
  )
}
