import { useTranslation } from 'react-i18next'
import { Check, ShieldCheck } from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import type { UserRole } from '../types/user.types'

const rolesList: UserRole[] = ['ADMIN', 'ENGINEER', 'OPERATOR', 'VIEWER']

export default function RolesPage() {
  const { t } = useTranslation()

  const roleDefinitions = rolesList.map((role) => {
    let permissions: string[] = []
    if (role === 'ADMIN') {
      permissions = [
        t('roles.ADMIN.p1'),
        t('roles.ADMIN.p2'),
        t('roles.ADMIN.p3'),
        t('roles.ADMIN.p4'),
      ]
    } else if (role === 'ENGINEER') {
      permissions = [
        t('roles.ENGINEER.p1'),
        t('roles.ENGINEER.p2'),
        t('roles.ENGINEER.p3'),
      ]
    } else if (role === 'OPERATOR') {
      permissions = [
        t('roles.OPERATOR.p1'),
        t('roles.OPERATOR.p2'),
      ]
    } else if (role === 'VIEWER') {
      permissions = [
        t('roles.VIEWER.p1'),
      ]
    }

    return {
      role,
      description: t(`roles.${role}.desc`),
      permissions,
    }
  })

  return (
    <DashboardLayout title={t('roles.title')} breadcrumb={t('roles.breadcrumb')}>
      <div className="space-y-5">
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
          {t('roles.notice')}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {roleDefinitions.map(({ role, description, permissions }) => (
            <article
              key={role}
              className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0b1424]"
            >
              <div className="flex items-center gap-3">
                <span className="rounded-xl bg-blue-50 p-2.5 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                  <ShieldCheck size={20} />
                </span>
                <div>
                  <h2 className="font-semibold text-slate-900 dark:text-white">{role}</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{description}</p>
                </div>
              </div>
              <ul className="mt-4 space-y-2">
                {permissions.map((permission) => (
                  <li key={permission} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <Check size={15} className="text-emerald-500 dark:text-emerald-400" />
                    {permission}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </DashboardLayout>
  )
}
