import { useState, useEffect, useRef, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  Folder,
  Users,
  ShieldCheck,
  Cable,
  Activity,
  Settings,
  Sun,
  Moon,
  ChevronsUpDown,
  LogOut,
  User as UserIcon,
  Menu,
  X,
  ChevronRight,
} from 'lucide-react'
import FineLogo from '../components/common/FineLogo'
import LanguageSwitcher from '../components/common/LanguageSwitcher'
import { useAuth } from '../features/auth/use-auth'
import { useTheme } from '../hooks/use-theme'
import { useTranslation } from 'react-i18next'
import { getRoleLabel } from '@/utils/role-label'
import { ROUTES } from '@/constants/routes'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

interface DashboardLayoutProps {
  title?: string
  subtitle?: ReactNode
  eyebrow?: string
  children: ReactNode
  action?: ReactNode
  breadcrumb?: string
  contentClassName?: string
}

export default function DashboardLayout({
  title,
  subtitle,
  eyebrow,
  children,
  action,
  breadcrumb,
  contentClassName,
}: DashboardLayoutProps) {
  const { t } = useTranslation()
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
  const [showLogoutAlert, setShowLogoutAlert] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const { resolvedTheme, toggleTheme } = useTheme()
  const isDarkMode = resolvedTheme === 'dark'
  const profileMenuRef = useRef<HTMLDivElement>(null)

  // Close profile menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleLogoutClick = () => {
    setIsProfileMenuOpen(false)
    setShowLogoutAlert(true)
  }

  const confirmLogout = async () => {
    try {
      setIsLoggingOut(true)
      await logout()
      navigate('/login')
    } catch {
      navigate('/login')
    } finally {
      setIsLoggingOut(false)
      setShowLogoutAlert(false)
    }
  }

  const navItemClasses = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors outline-none',
      isActive
        ? 'bg-primary text-primary-foreground !text-white shadow-sm font-semibold hover:bg-primary/95 hover:!text-white focus:!text-white focus-visible:!text-white [&>*]:!text-white'
        : 'text-muted-foreground hover:text-primary hover:bg-primary/10 focus-visible:text-primary focus-visible:bg-primary/10 focus-visible:ring-2 focus-visible:ring-primary/20',
    )

  return (
    <div className="h-screen h-[100dvh] max-h-[100dvh] bg-background text-foreground flex flex-col md:flex-row antialiased transition-colors overflow-hidden">
      {/* Mobile Header Bar */}
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-card border-b border-border sticky top-0 z-40 shrink-0">
        <Link to="/projects" className="flex items-center gap-2">
          <FineLogo size={24} />
          <span className="text-base font-bold text-foreground tracking-tight">
            Fine <span className="text-[#2575fc]">Designer</span>
          </span>
        </Link>
        <div className="flex items-center gap-1.5">
          <LanguageSwitcher />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={toggleTheme}
            className="h-8 w-8 rounded-full bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700/80 dark:hover:text-white transition-colors"
            title={isDarkMode ? t('common.themeLight') : t('common.themeDark')}
            aria-label={isDarkMode ? t('common.themeLight') : t('common.themeDark')}
          >
            {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setIsMobileNavOpen(!isMobileNavOpen)}
            aria-label="Toggle Navigation"
          >
            {isMobileNavOpen ? <X size={20} /> : <Menu size={20} />}
          </Button>
        </div>
      </div>

      {/* Sidebar */}
      <aside
        className={`fixed md:sticky top-0 left-0 h-screen h-[100dvh] max-h-[100dvh] md:h-full w-64 bg-card border-r border-border flex flex-col justify-between z-30 transition-transform duration-200 md:translate-x-0 ${
          isMobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col flex-1 overflow-y-auto">
          {/* Logo & Brand */}
          <div className="flex h-16 shrink-0 items-center gap-3 border-b border-border px-5">
            <FineLogo size={30} />
            <div className="flex flex-col">
              <span className="text-lg font-bold text-foreground tracking-tight leading-none">
                Fine <span className="text-[#2575fc]">Designer</span>
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-4 space-y-6 flex-1">
            {/* OVERVIEW */}
            <div>
              <div className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {t('nav.overview')}
              </div>
              <div className="space-y-1">
                <NavLink to="/projects" onClick={() => setIsMobileNavOpen(false)} className={navItemClasses}>
                  <Folder size={18} />
                  <span>{t('nav.projects')}</span>
                </NavLink>
              </div>
            </div>

            {/* ADMINISTRATION */}
            {(user?.permissions?.includes('users.manage') ||
              user?.permissions?.includes('roles.manage') ||
              user?.permissions?.includes('connections.manage')) && (
              <div>
                <div className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {t('nav.administration')}
                </div>
                <div className="space-y-1">
                  {user?.permissions?.includes('users.manage') && (
                    <NavLink to="/users" onClick={() => setIsMobileNavOpen(false)} className={navItemClasses}>
                      <Users size={18} />
                      <span>{t('nav.users')}</span>
                    </NavLink>
                  )}
                  {user?.permissions?.includes('roles.manage') && (
                    <NavLink to="/roles" onClick={() => setIsMobileNavOpen(false)} className={navItemClasses}>
                      <ShieldCheck size={18} />
                      <span>{t('nav.roles')}</span>
                    </NavLink>
                  )}
                  {user?.permissions?.includes('connections.manage') && (
                    <NavLink
                      to={ROUTES.connections}
                      onClick={() => setIsMobileNavOpen(false)}
                      className={navItemClasses}
                    >
                      <Cable size={18} />
                      <span>{t('nav.connections')}</span>
                    </NavLink>
                  )}
                </div>
              </div>
            )}

            {/* SYSTEM */}
            <div>
              <div className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {t('nav.system')}
              </div>
              <div className="space-y-1">
                <NavLink to="/system-health" onClick={() => setIsMobileNavOpen(false)} className={navItemClasses}>
                  <Activity size={18} />
                  <span>{t('nav.systemHealth')}</span>
                </NavLink>
                <NavLink to="/settings" onClick={() => setIsMobileNavOpen(false)} className={navItemClasses}>
                  <Settings size={18} />
                  <span>{t('nav.settings')}</span>
                </NavLink>
              </div>
            </div>
          </nav>
        </div>

        {/* User Profile Footer */}
        <div className="p-3 border-t border-border relative" ref={profileMenuRef}>
          <button
            type="button"
            onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
            className="w-full flex items-center justify-between p-2 rounded-md hover:bg-muted transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-blue-600 border border-blue-700/50 dark:border-blue-500/50 text-white flex items-center justify-center font-semibold text-xs tracking-wider shadow-sm">
                {user?.displayName
                  ? user.displayName
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()
                  : 'TN'}
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-foreground leading-tight">
                  {user?.displayName || 'Tran Ninh'}
                </span>
                <span className="text-xs text-muted-foreground leading-tight">
                  {user ? getRoleLabel(t, user.role) : 'User'}
                </span>
              </div>
            </div>
            <ChevronsUpDown size={16} className="text-muted-foreground" />
          </button>

          {/* Profile Dropdown */}
          {isProfileMenuOpen && (
            <div className="absolute bottom-16 left-3 right-3 bg-popover border border-border rounded-md shadow-xl py-1 z-50 text-sm">
              <Link
                to="/profile"
                onClick={() => setIsProfileMenuOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2 text-popover-foreground hover:bg-muted"
              >
                <UserIcon size={16} />
                <span>{t('common.profile')}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogoutClick}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-destructive hover:bg-destructive/10 text-left cursor-pointer"
              >
                <LogOut size={16} />
                <span>{t('common.logout')}</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {/* Top Bar Header */}
        <header className="hidden md:flex h-16 px-6 md:px-8 border-b border-border bg-card/80 backdrop-blur sticky top-0 z-20 items-center justify-end gap-3.5 shrink-0">
          <LanguageSwitcher />

          {/* Theme Toggle */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            className="h-9 w-9 rounded-full bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700/80 dark:hover:text-white transition-colors"
            title={isDarkMode ? t('common.themeLight') : t('common.themeDark')}
            aria-label={isDarkMode ? t('common.themeLight') : t('common.themeDark')}
          >
            {isDarkMode ? <Sun size={17} /> : <Moon size={17} />}
          </Button>
        </header>

        {/* Page Content Body */}
        <main
          className={cn(
            'flex-1 p-4 sm:p-6 md:p-8 pb-8 sm:pb-10 [padding-bottom:max(2.5rem,calc(1.5rem+env(safe-area-inset-bottom,0px)))] overflow-y-auto flex flex-col min-h-0',
            contentClassName,
          )}
        >
          {/* If page has title or eyebrow, render header */}
          {title && (
            <div className="mb-6">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5 font-medium">
                {typeof breadcrumb === 'string' && breadcrumb.includes('>')
                  ? breadcrumb.split('>').map((part, index, arr) => (
                      <span key={index} className="flex items-center gap-1.5">
                        <span
                          className={
                            index === arr.length - 1 ? 'text-foreground font-semibold' : 'text-muted-foreground'
                          }
                        >
                          {part.trim()}
                        </span>
                        {index < arr.length - 1 && <ChevronRight size={12} className="text-muted-foreground" />}
                      </span>
                    ))
                  : breadcrumb || eyebrow || 'Overview > Projects'}
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h1 className="text-2xl md:text-3xl font-bold text-foreground tracking-tight">{title}</h1>
                  {subtitle && <p className="mt-1 text-sm text-muted-foreground font-normal">{subtitle}</p>}
                </div>
                {action && <div>{action}</div>}
              </div>
            </div>
          )}

          {children}
        </main>
      </div>

      {/* Logout Confirmation Alert Dialog */}
      <AlertDialog open={showLogoutAlert} onOpenChange={setShowLogoutAlert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-2.5 mb-1">
              <span className="p-2 rounded-md flex items-center justify-center shrink-0 bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <LogOut size={20} />
              </span>
              <AlertDialogTitle>{t('auth.logoutModal.title')}</AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-slate-600 dark:text-slate-400">
              {t('auth.logoutModal.description')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isLoggingOut}>{t('auth.logoutModal.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={isLoggingOut}
              onClick={(e) => {
                e.preventDefault()
                void confirmLogout()
              }}
              className="bg-rose-600 hover:bg-rose-700 text-white focus:ring-rose-600"
            >
              {isLoggingOut ? t('common.loading') : t('auth.logoutModal.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
