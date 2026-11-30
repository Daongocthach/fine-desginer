import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import type { User } from '@/types/user.types'
import { getAvatarStyle, getSingleInitial } from '@/utils/avatar.utils'
import { cn } from '@/utils/cn'
import { UserRoleBadge, UserStatusBadge } from './UserBadges'

const HEAD_CLASS = 'h-11 px-4 text-pj-body font-medium normal-case tracking-normal text-pj-fg-2'
const CELL_CLASS = 'h-13 px-4 py-2'

interface UsersTableProps {
  users: readonly User[]
  currentUserId?: string
  onEdit: (user: User) => void
  onDelete: (user: User) => void
  /** Whether the signed-in user may edit or delete this account (see `manageableRoleCodes`). */
  canManage?: (user: User) => boolean
  /** Role display names by code (custom roles). */
  roleNames?: ReadonlyMap<string, string>
}

function UserRowMenu({
  user,
  onEdit,
  onDelete,
  canManage,
  isSelf,
}: {
  user: User
  onEdit: () => void
  onDelete: () => void
  canManage: boolean
  isSelf: boolean
}) {
  const { t } = useTranslation()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          disabled={!canManage}
          aria-label={t('users.actionsAria', { username: user.username })}
          className="h-7 w-7 rounded-md text-pj-muted hover:bg-pj-hover hover:text-pj-fg"
        >
          <MoreHorizontal size={18} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem className="flex cursor-pointer items-center gap-2.5" onSelect={onEdit}>
          <Pencil size={14} />
          <span>{t('users.actions.edit')}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={isSelf}
          className="flex cursor-pointer items-center gap-2.5 text-destructive focus:bg-destructive/10 focus:text-destructive"
          onSelect={onDelete}
        >
          <Trash2 size={14} />
          <span>{t('users.actions.delete')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Users list (Stitch): avatar + name + username, role, status and a row menu. */
export function UsersTable({
  users,
  currentUserId,
  onEdit,
  onDelete,
  canManage = () => true,
  roleNames,
}: UsersTableProps) {
  const { t } = useTranslation()
  return (
    <Table className="table-fixed text-left" wrapperClassName="h-auto flex-none rounded-none border-0">
      <TableHeader className="bg-pj-surface">
        <TableRow className="border-b border-pj-border hover:bg-transparent">
          <TableHead className={cn(HEAD_CLASS, 'w-[55%]')}>{t('users.columns.user')}</TableHead>
          <TableHead className={cn(HEAD_CLASS, 'w-[18%]')}>{t('users.columns.role')}</TableHead>
          <TableHead className={cn(HEAD_CLASS, 'w-[18%]')}>{t('users.columns.status')}</TableHead>
          <TableHead className={cn(HEAD_CLASS, 'w-[9%] text-right')}>{t('users.columns.actions')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="divide-y divide-pj-divider">
        {users.map((user) => {
          const name = user.displayName || user.username
          const initial = getSingleInitial(name)
          return (
            <TableRow key={user.id} className="border-0 hover:bg-pj-row-hover">
              <TableCell className={CELL_CLASS}>
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                    style={getAvatarStyle(initial)}
                  >
                    {initial}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-pj-body font-medium leading-snug text-pj-fg">{name}</div>
                    <div className="truncate text-xs text-pj-muted">{user.username}</div>
                  </div>
                </div>
              </TableCell>
              <TableCell className={CELL_CLASS}>
                <UserRoleBadge role={user.role} name={roleNames?.get(user.role)} />
              </TableCell>
              <TableCell className={CELL_CLASS}>
                <UserStatusBadge status={user.status} />
              </TableCell>
              <TableCell className={cn(CELL_CLASS, 'text-right')}>
                <UserRowMenu
                  user={user}
                  canManage={canManage(user)}
                  isSelf={user.id === currentUserId}
                  onEdit={() => onEdit(user)}
                  onDelete={() => onDelete(user)}
                />
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
