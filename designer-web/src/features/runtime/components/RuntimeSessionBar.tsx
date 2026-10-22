import { LogIn, LogOut, UserRound, UsersRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { useRuntimeLogout } from '../hooks/useRuntimeSession'
import type { RuntimeUser } from '../types/runtime.types'
import { canSeeAccounts } from '../utils/runtime-auth.utils'

export interface RuntimeSessionBarProps {
  projectId: string
  user: RuntimeUser | null
  /** PUBLIC projects: open the sign-in screen. */
  onSignIn?: () => void
  /** Roles with `users.view` / `users.manage`: open the account list. */
  onManageAccounts?: () => void
}

/** Small overlay with the signed-in runtime account and sign-out (or sign-in for guests). */
export function RuntimeSessionBar({ projectId, user, onSignIn, onManageAccounts }: RuntimeSessionBarProps) {
  const { t } = useTranslation()
  const logout = useRuntimeLogout(projectId)
  if (!user && !onSignIn) return null

  return (
    <div className="fixed right-2 top-2 z-50 flex items-center gap-1 rounded-xl border border-border/60 bg-background/85 p-1 text-xs text-foreground shadow-sm backdrop-blur">
      {user ? (
        <>
          <span
            className="flex items-center gap-1.5 px-2"
            title={[user.employeeCode, user.department, user.workshop].filter(Boolean).join(' · ')}
          >
            <UserRound size={14} aria-hidden="true" />
            <span className="max-w-40 truncate font-mono font-medium">{user.employeeCode}</span>
            {user.role && <span className="text-muted-foreground">· {user.role.name}</span>}
          </span>
          {onManageAccounts && canSeeAccounts(user.role?.permissions) && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={onManageAccounts}
              aria-label={t('runtime.accounts.open')}
              title={t('runtime.accounts.open')}
            >
              <UsersRound size={14} />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
            aria-label={t('runtime.auth.signOut')}
            title={t('runtime.auth.signOut')}
          >
            <LogOut size={14} />
          </Button>
        </>
      ) : (
        <Button type="button" variant="ghost" size="xs" className="gap-1.5" onClick={onSignIn}>
          <LogIn size={14} aria-hidden="true" />
          {t('runtime.auth.signIn')}
        </Button>
      )}
    </div>
  )
}
