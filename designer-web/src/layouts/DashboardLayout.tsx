import { useCallback, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Menu, PanelLeftClose, PanelLeftOpen, Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FineLogo } from '@/common/components/FineLogo'
import { LanguageSwitcher } from '@/common/components/LanguageSwitcher'
import { ThemeToggleButton } from '@/common/components/ThemeToggleButton'
import { Button } from '@/common/components/ui/button'
import { ROUTES } from '@/constants/routes'
import { LogoutConfirmDialog } from '@/features/auth/components/LogoutConfirmDialog'
import { formatShortcut } from '@/features/designer/utils/shortcut.utils'
import { cn } from '@/utils/cn'
import { CommandPalette } from './dashboard/CommandPalette'
import { DashboardNav } from './dashboard/DashboardNav'
import { PageHeading } from './dashboard/PageHeading'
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
    <span className={cn('truncate text-sm font-semibold leading-none tracking-tight text-foreground', className)}>
      FINE Designer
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
  const shortcutLabel = formatShortcut(['mod', 'K'])

  return (
    <div className="h-screen h-[100dvh] max-h-[100dvh] bg-background text-foreground flex flex-col md:flex-row antialiased transition-colors overflow-hidden">
      {/* Mobile header bar */}
      <div className="md:hidden flex h-12 items-center justify-between px-4 bg-card border-b border-border sticky top-0 z-40 shrink-0">
        <Link to={ROUTES.projects} className="flex items-center gap-2">
          <FineLogo size={22} />
          <BrandName />
        </Link>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={openPalette}
            aria-label={t('commandPalette.title')}
            className={iconButtonClassName}
          >
            <Search size={16} />
          </Button>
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
          <Link
            to={ROUTES.projects}
            onClick={closeMobileNav}
            className={cn(
              'flex h-12 shrink-0 items-center gap-2.5 px-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              sidebar.collapsed && 'md:justify-center md:px-0',
            )}
          >
            <FineLogo size={22} />
            <BrandName className={cn(sidebar.collapsed && 'md:hidden')} />
          </Link>
          <DashboardNav collapsed={sidebar.collapsed} onNavigate={closeMobileNav} />
        </div>
        <UserMenu collapsed={sidebar.collapsed} onLogout={() => setShowLogoutAlert(true)} />
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <header className="hidden md:flex h-12 px-4 border-b border-border bg-background sticky top-0 z-20 items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={sidebar.toggle}
            aria-label={sidebar.collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
            title={sidebar.collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
            className={iconButtonClassName}
          >
            {sidebar.collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openPalette}
            className="w-64 justify-start gap-2 font-normal text-muted-foreground"
          >
            <Search size={14} aria-hidden="true" />
            <span className="flex-1 text-left">{t('commandPalette.open')}</span>
            <kbd className="rounded border border-border bg-muted px-1.5 font-mono text-3xs text-muted-foreground">
              {shortcutLabel}
            </kbd>
          </Button>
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
