import { Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import type { User } from '@/types/user.types'
import { UserRoleBadge, UserStatusBadge } from './UserBadges'

interface UsersTableProps {
  users: readonly User[]
  currentUserId?: string
  onEdit: (user: User) => void
  onDelete: (user: User) => void
}

export function UsersTable({ users, currentUserId, onEdit, onDelete }: UsersTableProps) {
  const { t } = useTranslation()
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-[#0d192c] dark:text-slate-400">
          <tr>
            <th className="px-5 py-3">{t('users.columns.user')}</th>
            <th className="px-5 py-3">{t('users.columns.role')}</th>
            <th className="px-5 py-3">{t('users.columns.status')}</th>
            <th className="px-5 py-3 text-right">{t('users.columns.actions')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
          {users.map((user) => (
            <tr
              key={user.id}
              className="text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40"
            >
              <td className="px-5 py-4">
                <strong className="block text-slate-900 dark:text-white">{user.displayName}</strong>
                <span className="text-xs text-slate-500">{user.username}</span>
              </td>
              <td className="px-5 py-4">
                <UserRoleBadge role={user.role} />
              </td>
              <td className="px-5 py-4">
                <UserStatusBadge status={user.status} />
              </td>
              <td className="px-5 py-4">
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={t('users.editAria', { username: user.username })}
                    onClick={() => onEdit(user)}
                  >
                    <Pencil size={14} />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    disabled={user.id === currentUserId}
                    aria-label={t('users.deleteAria', { username: user.username })}
                    onClick={() => onDelete(user)}
                    className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
