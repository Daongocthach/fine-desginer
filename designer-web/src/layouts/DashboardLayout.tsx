import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FineLogo } from '@/common/components/FineLogo'
import { LanguageSwitcher } from '@/common/components/LanguageSwitcher'
import { ThemeToggleButton } from '@/common/components/ThemeToggleButton'
import { Button } from '@/common/components/ui/button'
import { ROUTES } from '@/constants/routes'
import { LogoutConfirmDialog } from '@/features/auth/components/LogoutConfirmDialog'
import { cn } from '@/utils/cn'
import { DashboardNav } from './dashboard/DashboardNav'
import { PageHeading } from './dashboard/PageHeading'
import { UserMenu } from './dashboard/UserMenu'

interface DashboardLayoutProps {
  title?: string
  subtitle?: ReactNode
  children: ReactNode
  action?: ReactNode
  /** Shown above the title, with `>` between levels. */
  breadcrumb?: string
  contentClassName?: string
}

const themeButtonClassName = 'text-muted-foreground hover:text-foreground'

function BrandName() {
  return (
    <>
      FINE <span className="font-medium text-muted-foreground">Designer</span>
    </>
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
  const closeMobileNav = () => setIsMobileNavOpen(false)

  return (
    <div className="h-screen h-[100dvh] max-h-[100dvh] bg-background text-foreground flex flex-col md:flex-row antialiased transition-colors overflow-hidden">
      {/* Mobile header bar */}
      <div className="md:hidden flex h-12 items-center justify-between px-4 bg-card border-b border-border sticky top-0 z-40 shrink-0">
        <Link to={ROUTES.projects} className="flex items-center gap-2">
          <FineLogo size={22} />
          <span className="text-sm font-semibold tracking-tight text-foreground">
            <BrandName />
          </span>
        </Link>
        <div className="flex items-center gap-1.5">
          <LanguageSwitcher />
          <ThemeToggleButton size="icon-sm" iconSize={16} className={themeButtonClassName} />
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

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed md:sticky top-0 left-0 h-screen h-[100dvh] max-h-[100dvh] md:h-full w-60 bg-card border-r border-border flex flex-col justify-between z-30 transition-transform duration-200 md:translate-x-0',
          isMobileNavOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex flex-col flex-1 overflow-y-auto">
          <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-border px-4">
            <FineLogo size={24} />
            <span className="text-sm font-semibold leading-none tracking-tight text-foreground">
              <BrandName />
            </span>
          </div>
          <DashboardNav onNavigate={closeMobileNav} />
        </div>
        <UserMenu onLogout={() => setShowLogoutAlert(true)} />
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <header className="hidden md:flex h-12 px-6 border-b border-border bg-card sticky top-0 z-20 items-center justify-end gap-1 shrink-0">
          <LanguageSwitcher />
          <ThemeToggleButton size="icon-sm" iconSize={16} className={themeButtonClassName} />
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

      <LogoutConfirmDialog open={showLogoutAlert} onOpenChange={setShowLogoutAlert} />
    </div>
  )
}
