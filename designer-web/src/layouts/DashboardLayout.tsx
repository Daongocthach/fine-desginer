import { useState, useEffect, useRef, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Folder,
  Users,
  ShieldCheck,
  Activity,
  ClipboardList,
  Settings,
  Search,
  Bell,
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
import { useAuth } from '../features/auth/use-auth'
import { cn } from '@/lib/utils'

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
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
  const [isDarkMode, setIsDarkMode] = useState(true)
  const [topSearch, setTopSearch] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)
  const profileMenuRef = useRef<HTMLDivElement>(null)

  // Keyboard shortcut Ctrl+K / Cmd+K to focus search
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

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

  const handleLogout = async () => {
    try {
      await logout()
      navigate('/login')
    } catch {
      navigate('/login')
    }
  }

  const navItemClasses = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[#1b5bd8] text-white shadow-sm font-semibold'
        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
    }`

  return (
    <div className="min-h-screen bg-[#070d18] text-slate-100 flex flex-col md:flex-row antialiased">
      {/* Mobile Header Bar */}
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-[#0a1120] border-b border-slate-800/80 sticky top-0 z-40">
        <Link to="/projects" className="flex items-center gap-2">
          <FineLogo size={24} />
          <span className="text-base font-bold text-white tracking-tight">
            Fine <span className="text-[#2575fc]">Designer</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setIsMobileNavOpen(!isMobileNavOpen)}
          className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800/60"
          aria-label="Toggle Navigation"
        >
          {isMobileNavOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {/* Sidebar */}
      <aside
        className={`fixed md:sticky top-0 left-0 h-screen w-64 bg-[#09101d] border-r border-slate-800/80 flex flex-col justify-between z-30 transition-transform duration-200 md:translate-x-0 ${
          isMobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col flex-1 overflow-y-auto">
          {/* Logo & Brand */}
          <div className="p-5 flex items-center gap-3 border-b border-slate-800/60">
            <FineLogo size={30} />
            <div className="flex flex-col">
              <span className="text-lg font-bold text-white tracking-tight leading-none">
                Fine <span className="text-[#2575fc]">Designer</span>
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-4 space-y-6 flex-1">
            {/* OVERVIEW */}
            <div>
              <div className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">Overview</div>
              <div className="space-y-1">
                <NavLink to="/dashboard" onClick={() => setIsMobileNavOpen(false)} className={navItemClasses}>
                  <LayoutDashboard size={18} />
                  <span>Dashboard</span>
                </NavLink>
                <NavLink to="/projects" onClick={() => setIsMobileNavOpen(false)} className={navItemClasses}>
                  <Folder size={18} />
                  <span>Projects</span>
                </NavLink>
              </div>
            </div>

            {/* ADMINISTRATION */}
            {user?.role === 'ADMIN' && (
              <div>
                <div className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Administration
                </div>
                <div className="space-y-1">
                  <NavLink to="/users" onClick={() => setIsMobileNavOpen(false)} className={navItemClasses}>
                    <Users size={18} />
                    <span>Users</span>
                  </NavLink>
                  <NavLink to="/roles" onClick={() => setIsMobileNavOpen(false)} className={navItemClasses}>
                    <ShieldCheck size={18} />
                    <span>Roles & Permissions</span>
                  </NavLink>
                </div>
              </div>
            )}

            {/* SYSTEM */}
            <div>
              <div className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">System</div>
              <div className="space-y-1">
                <NavLink to="/system-health" onClick={() => setIsMobileNavOpen(false)} className={navItemClasses}>
                  <Activity size={18} />
                  <span>System Health</span>
                </NavLink>
                <NavLink to="/audit-logs" onClick={() => setIsMobileNavOpen(false)} className={navItemClasses}>
                  <ClipboardList size={18} />
                  <span>Audit Logs</span>
                </NavLink>
                <NavLink to="/settings" onClick={() => setIsMobileNavOpen(false)} className={navItemClasses}>
                  <Settings size={18} />
                  <span>Settings</span>
                </NavLink>
              </div>
            </div>
          </nav>
        </div>

        {/* User Profile Footer */}
        <div className="p-3 border-t border-slate-800/80 relative" ref={profileMenuRef}>
          <button
            type="button"
            onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
            className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-slate-800/50 transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-blue-600/20 border border-blue-500/40 text-blue-400 flex items-center justify-center font-semibold text-xs tracking-wider">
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
                <span className="text-sm font-semibold text-white leading-tight">
                  {user?.displayName || 'Tran Ninh'}
                </span>
                <span className="text-xs text-slate-400 leading-tight">{user?.role || 'User'}</span>
              </div>
            </div>
            <ChevronsUpDown size={16} className="text-slate-500" />
          </button>

          {/* Profile Dropdown */}
          {isProfileMenuOpen && (
            <div className="absolute bottom-16 left-3 right-3 bg-[#0d1627] border border-slate-700/80 rounded-xl shadow-xl py-1.5 z-50 text-sm">
              <Link
                to="/profile"
                onClick={() => setIsProfileMenuOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2 text-slate-300 hover:text-white hover:bg-slate-800/60"
              >
                <UserIcon size={16} />
                <span>Hồ sơ cá nhân</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 text-left"
              >
                <LogOut size={16} />
                <span>Đăng xuất</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 md:h-screen md:overflow-hidden">
        {/* Top Bar Header */}
        <header className="h-16 px-6 md:px-8 border-b border-slate-800/60 bg-[#080f1c]/80 backdrop-blur sticky top-0 z-20 flex items-center justify-end gap-3.5 shrink-0">
          {/* Top Search */}
          <div className="relative w-64 md:w-80">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={topSearch}
              onChange={(e) => setTopSearch(e.target.value)}
              placeholder="Search..."
              className="w-full bg-[#0d1627] border border-slate-800 hover:border-slate-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-lg pl-9 pr-14 py-1.5 text-xs md:text-sm text-slate-200 placeholder-slate-500 outline-none transition-all"
            />
            <span className="absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 bg-slate-800/70 border border-slate-700/60 rounded">
              Ctrl + K
            </span>
          </div>

          {/* Notifications */}
          <button
            type="button"
            className="relative p-2 text-slate-400 hover:text-white hover:bg-slate-800/60 rounded-lg transition-colors"
            title="Notifications"
            aria-label="Notifications"
          >
            <Bell size={18} />
            <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center leading-none">
              1
            </span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800/60 rounded-lg transition-colors"
            title="Toggle theme"
            aria-label="Toggle theme"
          >
            {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </header>

        {/* Page Content Body */}
        <main className={cn('flex-1 p-6 md:p-8 overflow-y-auto flex flex-col min-h-0', contentClassName)}>
          {/* If page has title or eyebrow, render header */}
          {title && (
            <div className="mb-6">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1.5 font-medium">
                {typeof breadcrumb === 'string' && breadcrumb.includes('>')
                  ? breadcrumb.split('>').map((part, index, arr) => (
                      <span key={index} className="flex items-center gap-1.5">
                        <span className={index === arr.length - 1 ? 'text-slate-300' : 'text-slate-400'}>
                          {part.trim()}
                        </span>
                        {index < arr.length - 1 && <ChevronRight size={12} className="text-slate-500" />}
                      </span>
                    ))
                  : breadcrumb || eyebrow || 'Overview > Projects'}
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">{title}</h1>
                  {subtitle && <p className="mt-1 text-sm text-slate-400 font-normal">{subtitle}</p>}
                </div>
                {action && <div>{action}</div>}
              </div>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  )
}
