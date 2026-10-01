import type { ComponentType, ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { Activity, Cable, Folder, Settings, ShieldCheck, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ROUTES } from '@/constants/routes'
import { PERMISSIONS } from '@/features/auth/constants'
import { hasGrantedPermission } from '@/features/auth/utils/permission.utils'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { cn } from '@/utils/cn'

const navItemClasses = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors outline-none',
    isActive
      ? 'bg-primary text-primary-foreground !text-white shadow-sm font-semibold hover:bg-primary/95 hover:!text-white focus:!text-white focus-visible:!text-white [&>*]:!text-white'
      : 'text-muted-foreground hover:text-primary hover:bg-primary/10 focus-visible:text-primary focus-visible:bg-primary/10 focus-visible:ring-2 focus-visible:ring-primary/20',
  )

function NavSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{title}</div>
      <div className="space-y-1">{children}</div>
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
      <Icon size={18} />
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
  const canManageConnections = hasGrantedPermission(user, PERMISSIONS.connectionsManage)

  return (
    <nav className="p-4 space-y-6 flex-1" aria-label={t('nav.main')}>
      <NavSection title={t('nav.overview')}>
        <NavItem to={ROUTES.projects} icon={Folder} label={t('nav.projects')} onNavigate={onNavigate} />
      </NavSection>

      {(canManageUsers || canManageRoles || canManageConnections) && (
        <NavSection title={t('nav.administration')}>
          {canManageUsers && <NavItem to={ROUTES.users} icon={Users} label={t('nav.users')} onNavigate={onNavigate} />}
          {canManageRoles && (
            <NavItem to={ROUTES.roles} icon={ShieldCheck} label={t('nav.roles')} onNavigate={onNavigate} />
          )}
          {canManageConnections && (
            <NavItem to={ROUTES.connections} icon={Cable} label={t('nav.connections')} onNavigate={onNavigate} />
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
