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
        <thead className="border-b border-border bg-muted text-xs uppercase text-muted-foreground">
          <tr>
            <th className="px-5 py-3">{t('users.columns.user')}</th>
            <th className="px-5 py-3">{t('users.columns.role')}</th>
            <th className="px-5 py-3">{t('users.columns.status')}</th>
            <th className="px-5 py-3 text-right">{t('users.columns.actions')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {users.map((user) => (
            <tr key={user.id} className="text-foreground/80 transition-colors hover:bg-accent">
              <td className="px-5 py-4">
                <strong className="block text-foreground">{user.displayName}</strong>
                <span className="text-xs text-muted-foreground">{user.username}</span>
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
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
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
