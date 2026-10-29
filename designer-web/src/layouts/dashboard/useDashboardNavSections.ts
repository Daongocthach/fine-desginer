import type { ComponentType } from 'react'
import { Activity, Folder, Settings, ShieldCheck, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ROUTES } from '@/constants/routes'
import { PERMISSIONS } from '@/features/auth/constants'
import { hasGrantedPermission } from '@/features/auth/utils/permission.utils'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'

export interface DashboardNavItem {
  to: string
  label: string
  icon: ComponentType<{ size?: number; className?: string }>
}

export interface DashboardNavSection {
  title: string
  items: DashboardNavItem[]
}

/** Sections of the dashboard navigation. Administration links follow the permissions granted to the user's role. */
export function useDashboardNavSections(): DashboardNavSection[] {
  const { t } = useTranslation()
  const user = useAuthStore(selectCurrentUser)
  const canManageUsers = hasGrantedPermission(user, PERMISSIONS.usersManage)
  const canManageRoles = hasGrantedPermission(user, PERMISSIONS.rolesManage)

  const administration: DashboardNavItem[] = []
  if (canManageUsers) administration.push({ to: ROUTES.users, icon: Users, label: t('nav.users') })
  if (canManageRoles) administration.push({ to: ROUTES.roles, icon: ShieldCheck, label: t('nav.roles') })

  return [
    { title: t('nav.overview'), items: [{ to: ROUTES.projects, icon: Folder, label: t('nav.projects') }] },
    ...(administration.length > 0 ? [{ title: t('nav.administration'), items: administration }] : []),
    {
      title: t('nav.system'),
      items: [
        { to: ROUTES.systemHealth, icon: Activity, label: t('nav.systemHealth') },
        { to: ROUTES.settings, icon: Settings, label: t('nav.settings') },
      ],
    },
  ]
}
