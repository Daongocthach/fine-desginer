import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronsUpDown, LogOut, User as UserIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ROUTES } from '@/constants/routes'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { getInitials } from '@/utils/avatar.utils'
import { getRoleLabel } from '@/utils/role-label'
import { Button } from '@/common/components/ui/button'

/** Account footer of the sidebar with links to the profile and sign-out. */
export function UserMenu({ onLogout }: { onLogout: () => void }) {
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
    <div className="p-3 border-t border-border relative" ref={menuRef}>
      <Button
        type="button"
        variant="ghost"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="h-auto w-full justify-between p-2 font-normal text-left hover:bg-muted active:scale-100"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-primary border border-primary/50 text-primary-foreground flex items-center justify-center font-semibold text-xs tracking-wider shadow-sm">
            {getInitials(displayName)}
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-foreground leading-tight">{displayName}</span>
            <span className="text-xs text-muted-foreground leading-tight">
              {user ? getRoleLabel(t, user.role) : ''}
            </span>
          </div>
        </div>
        <ChevronsUpDown size={16} className="text-muted-foreground" />
      </Button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-16 left-3 right-3 bg-popover border border-border rounded-md shadow-xl py-1 z-50 text-sm"
        >
          <Link
            to={ROUTES.profile}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 px-3.5 py-2 text-popover-foreground hover:bg-muted"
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
            className="h-auto w-full justify-start gap-2.5 rounded-none px-3.5 py-2 font-normal text-destructive hover:bg-destructive/10 hover:text-destructive active:scale-100"
          >
            <LogOut size={16} />
            <span>{t('common.logout')}</span>
          </Button>
        </div>
      )}
    </div>
  )
}
