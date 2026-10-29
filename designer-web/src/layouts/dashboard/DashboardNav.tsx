import type { ComponentType, ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { Activity, Folder, Settings, ShieldCheck, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ROUTES } from '@/constants/routes'
import { PERMISSIONS } from '@/features/auth/constants'
import { hasGrantedPermission } from '@/features/auth/utils/permission.utils'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { cn } from '@/utils/cn'

const navItemClasses = ({ isActive }: { isActive: boolean }) =>
  cn(
    'relative flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
    "before:absolute before:inset-y-1.5 before:-left-3 before:w-0.5 before:rounded-full before:content-['']",
    isActive
      ? 'bg-accent text-foreground before:bg-primary [&>svg]:text-primary'
      : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground before:bg-transparent',
  )

function NavSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 px-3 font-mono text-3xs font-medium uppercase tracking-widest text-muted-foreground/80">
        {title}
      </div>
      <div className="space-y-0.5">{children}</div>
    </div>
  )
}

interface NavItemProps {
  to: string
  icon: ComponentType<{ size?: number }>
  label: string
  onNavigate: () => void
}

function NavItem({ to, icon: Icon, label, onNavigate }: NavItemProps) {
  return (
    <NavLink to={to} onClick={onNavigate} className={navItemClasses}>
      <Icon size={16} />
      <span>{label}</span>
    </NavLink>
  )
}

/** Sidebar navigation. Administration links follow the permissions granted to the user's role. */
export function DashboardNav({ onNavigate }: { onNavigate: () => void }) {
  const { t } = useTranslation()
  const user = useAuthStore(selectCurrentUser)
  const canManageUsers = hasGrantedPermission(user, PERMISSIONS.usersManage)
  const canManageRoles = hasGrantedPermission(user, PERMISSIONS.rolesManage)

  return (
    <nav className="flex-1 space-y-5 px-3 py-4" aria-label={t('nav.main')}>
      <NavSection title={t('nav.overview')}>
        <NavItem to={ROUTES.projects} icon={Folder} label={t('nav.projects')} onNavigate={onNavigate} />
      </NavSection>

      {(canManageUsers || canManageRoles) && (
        <NavSection title={t('nav.administration')}>
          {canManageUsers && <NavItem to={ROUTES.users} icon={Users} label={t('nav.users')} onNavigate={onNavigate} />}
          {canManageRoles && (
            <NavItem to={ROUTES.roles} icon={ShieldCheck} label={t('nav.roles')} onNavigate={onNavigate} />
          )}
        </NavSection>
      )}

      <NavSection title={t('nav.system')}>
        <NavItem to={ROUTES.systemHealth} icon={Activity} label={t('nav.systemHealth')} onNavigate={onNavigate} />
        <NavItem to={ROUTES.settings} icon={Settings} label={t('nav.settings')} onNavigate={onNavigate} />
      </NavSection>
    </nav>
  )
}
