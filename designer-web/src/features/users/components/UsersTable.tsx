import { Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { cn } from '@/utils/cn'
import type { User } from '@/types/user.types'
import { UserRoleBadge, UserStatusBadge } from './UserBadges'

const HEAD_CLASS = 'h-auto px-5 py-3 text-xs font-bold tracking-normal'
const CELL_CLASS = 'px-5 py-4 text-sm text-foreground/80'

interface UsersTableProps {
  users: readonly User[]
  currentUserId?: string
  onEdit: (user: User) => void
  onDelete: (user: User) => void
  /** Whether the signed-in user may edit or delete this account (see `manageableRoleCodes`). */
  canManage?: (user: User) => boolean
}

export function UsersTable({ users, currentUserId, onEdit, onDelete, canManage = () => true }: UsersTableProps) {
  const { t } = useTranslation()
  return (
    <Table className="text-left">
      <TableHeader className="bg-muted">
        <TableRow className="hover:bg-transparent">
          <TableHead className={HEAD_CLASS}>{t('users.columns.user')}</TableHead>
          <TableHead className={HEAD_CLASS}>{t('users.columns.role')}</TableHead>
          <TableHead className={HEAD_CLASS}>{t('users.columns.status')}</TableHead>
          <TableHead className={cn(HEAD_CLASS, 'text-right')}>{t('users.columns.actions')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((user) => (
          <TableRow key={user.id} className="hover:bg-accent">
            <TableCell className={CELL_CLASS}>
              <strong className="block text-foreground">{user.displayName}</strong>
              <span className="text-xs text-muted-foreground">{user.username}</span>
            </TableCell>
            <TableCell className={CELL_CLASS}>
              <UserRoleBadge role={user.role} />
            </TableCell>
            <TableCell className={CELL_CLASS}>
              <UserStatusBadge status={user.status} />
            </TableCell>
            <TableCell className={CELL_CLASS}>
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={!canManage(user)}
                  aria-label={t('users.editAria', { username: user.username })}
                  onClick={() => onEdit(user)}
                >
                  <Pencil size={14} />
                </Button>
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={user.id === currentUserId || !canManage(user)}
                  aria-label={t('users.deleteAria', { username: user.username })}
                  onClick={() => onDelete(user)}
                  className="text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
