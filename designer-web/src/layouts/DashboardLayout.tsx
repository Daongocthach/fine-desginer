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

const themeButtonClassName =
  'rounded-full bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700/80 dark:hover:text-white transition-colors'

function BrandName() {
  return (
    <>
      Fine <span className="text-[#2575fc]">Designer</span>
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
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-card border-b border-border sticky top-0 z-40 shrink-0">
        <Link to={ROUTES.projects} className="flex items-center gap-2">
          <FineLogo size={24} />
          <span className="text-base font-bold text-foreground tracking-tight">
            <BrandName />
          </span>
        </Link>
        <div className="flex items-center gap-1.5">
          <LanguageSwitcher />
          <ThemeToggleButton size="icon-sm" iconSize={16} className={cn('h-8 w-8', themeButtonClassName)} />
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
          'fixed md:sticky top-0 left-0 h-screen h-[100dvh] max-h-[100dvh] md:h-full w-64 bg-card border-r border-border flex flex-col justify-between z-30 transition-transform duration-200 md:translate-x-0',
          isMobileNavOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex flex-col flex-1 overflow-y-auto">
          <div className="flex h-16 shrink-0 items-center gap-3 border-b border-border px-5">
            <FineLogo size={30} />
            <div className="flex flex-col">
              <span className="text-lg font-bold text-foreground tracking-tight leading-none">
                <BrandName />
              </span>
            </div>
          </div>
          <DashboardNav onNavigate={closeMobileNav} />
        </div>
        <UserMenu onLogout={() => setShowLogoutAlert(true)} />
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <header className="hidden md:flex h-16 px-6 md:px-8 border-b border-border bg-card/80 backdrop-blur sticky top-0 z-20 items-center justify-end gap-3.5 shrink-0">
          <LanguageSwitcher />
          <ThemeToggleButton className={cn('h-9 w-9', themeButtonClassName)} />
        </header>

        <main
          className={cn(
            'flex-1 p-4 sm:p-6 md:p-8 pb-8 sm:pb-10 [padding-bottom:max(2.5rem,calc(1.5rem+env(safe-area-inset-bottom,0px)))] overflow-y-auto flex flex-col min-h-0',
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
