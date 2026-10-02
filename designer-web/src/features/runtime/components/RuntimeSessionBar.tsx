import { LogIn, LogOut, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { useRuntimeLogout } from '../hooks/useRuntimeSession'
import type { RuntimeUser } from '../types/runtime.types'

export interface RuntimeSessionBarProps {
  projectId: string
  user: RuntimeUser | null
  /** PUBLIC projects: open the sign-in screen. */
  onSignIn?: () => void
}

/** Small overlay with the signed-in runtime account and sign-out (or sign-in for guests). */
export function RuntimeSessionBar({ projectId, user, onSignIn }: RuntimeSessionBarProps) {
  const { t } = useTranslation()
  const logout = useRuntimeLogout(projectId)
  if (!user && !onSignIn) return null

  return (
    <div className="fixed right-2 top-2 z-50 flex items-center gap-1 rounded-xl border border-border/60 bg-background/85 p-1 text-xs text-foreground shadow-sm backdrop-blur">
      {user ? (
        <>
          <span className="flex items-center gap-1.5 px-2" title={user.username}>
            <UserRound size={14} aria-hidden="true" />
            <span className="max-w-40 truncate font-medium">{user.displayName || user.username}</span>
            <span className="text-muted-foreground">· {user.role.name}</span>
          </span>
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
