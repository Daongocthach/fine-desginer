import { Check, History, KeyRound, Lock, LockOpen, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import type { RuntimeRole, RuntimeUser } from '../types/runtime.types'
import { RuntimeUserStatusBadge } from './RuntimeUserStatusBadge'

export interface RuntimeUserRowProps {
  user: RuntimeUser
  roles: RuntimeRole[]
  busy: boolean
  /** Sets the account ACTIVE (approve or unlock) or LOCKED. */
  onStatus: (status: 'ACTIVE' | 'LOCKED') => void
  onEdit: () => void
  onHistory: () => void
  onResetPassword: () => void
  onDelete: () => void
}

/** One runtime account: code, role and status; rarer actions sit in a menu. */
export function RuntimeUserRow({
  user,
  roles,
  busy,
  onStatus,
  onEdit,
  onHistory,
  onResetPassword,
  onDelete,
}: RuntimeUserRowProps) {
  const { t } = useTranslation()
  const name = user.employeeCode
  const role = roles.find((item) => item.id === user.roleId)?.name ?? t('runtime.access.unknownRole')
  const meta = [role, user.department, user.workshop].filter(Boolean).join(' · ')

  return (
    <li className="flex items-center gap-2 px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate font-mono text-xs font-medium">{name}</p>
          {user.status !== 'ACTIVE' && <RuntimeUserStatusBadge status={user.status} />}
        </div>
        <p className="truncate text-2xs text-muted-foreground">{meta}</p>
      </div>
      {user.status !== 'ACTIVE' && (
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="shrink-0 gap-1"
          disabled={busy}
          onClick={() => onStatus('ACTIVE')}
        >
          {user.status === 'PENDING' ? (
            <Check size={13} aria-hidden="true" />
          ) : (
            <LockOpen size={13} aria-hidden="true" />
          )}
          {user.status === 'PENDING' ? t('runtime.access.approve') : t('runtime.access.unlock')}
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="shrink-0 text-muted-foreground"
            aria-label={t('runtime.access.userActions', { name })}
          >
            <MoreHorizontal size={14} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="text-xs">
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil size={14} aria-hidden="true" />
            {t('common.edit')}
          </DropdownMenuItem>
          {user.status === 'ACTIVE' && (
            <DropdownMenuItem disabled={busy} onSelect={() => onStatus('LOCKED')}>
              <Lock size={14} aria-hidden="true" />
              {t('runtime.access.lock')}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={onResetPassword}>
            <KeyRound size={14} aria-hidden="true" />
            {t('runtime.access.resetPasswordTitle')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onHistory}>
            <History size={14} aria-hidden="true" />
            {t('runtime.access.historyTitle')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={onDelete}>
            <Trash2 size={14} aria-hidden="true" />
            {t('common.delete')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
