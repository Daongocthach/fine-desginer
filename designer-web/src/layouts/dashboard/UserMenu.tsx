import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronsUpDown, LogOut, User as UserIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ROUTES } from '@/constants/routes'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { getInitials } from '@/utils/avatar.utils'
import { getRoleLabel } from '@/utils/role-label'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'

/** Account footer of the sidebar with links to the profile and sign-out. */
export function UserMenu({ collapsed = false, onLogout }: { collapsed?: boolean; onLogout: () => void }) {
  const { t } = useTranslation()
  const user = useAuthStore(selectCurrentUser)
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const displayName = user?.displayName || user?.username || ''

  return (
    <div className="relative border-t border-border p-2" ref={menuRef}>
      <Button
        type="button"
        variant="ghost"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={collapsed ? displayName : undefined}
        className={cn('h-auto w-full justify-between p-1.5 text-left font-normal', collapsed && 'md:justify-center')}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-2xs font-semibold text-primary-foreground">
            {getInitials(displayName)}
          </div>
          <div className={cn('flex min-w-0 flex-col', collapsed && 'md:hidden')}>
            <span className="truncate text-sm font-medium leading-tight text-foreground">{displayName}</span>
            <span className="text-xs text-muted-foreground leading-tight">
              {user ? getRoleLabel(t, user.role) : ''}
            </span>
          </div>
        </div>
        <ChevronsUpDown size={14} className={cn('shrink-0 text-muted-foreground', collapsed && 'md:hidden')} />
      </Button>

      {open && (
        <div
          role="menu"
          className={cn(
            'absolute bottom-14 left-2 z-50 w-52 rounded-lg border border-border bg-popover p-1 text-sm shadow-lg',
            !collapsed && 'right-2 w-auto',
          )}
        >
          <Link
            to={ROUTES.profile}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-popover-foreground hover:bg-accent"
          >
            <UserIcon size={16} />
            <span>{t('common.profile')}</span>
          </Link>
          <Button
            type="button"
            variant="ghost"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onLogout()
            }}
            className="h-auto w-full justify-start gap-2.5 rounded-md px-2.5 py-1.5 font-normal text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <LogOut size={16} />
            <span>{t('common.logout')}</span>
          </Button>
        </div>
      )}
    </div>
  )
}
