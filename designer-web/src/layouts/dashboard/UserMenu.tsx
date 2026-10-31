import { Link } from 'react-router-dom'
import { ChevronsUpDown, LogOut, User as UserIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ROUTES } from '@/constants/routes'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { getInitials } from '@/utils/avatar.utils'
import { getRoleLabel } from '@/utils/role-label'
import { Avatar, AvatarFallback } from '@/common/components/ui/avatar'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'

/** Account footer of the sidebar with links to the profile and sign-out. */
export function UserMenu({ collapsed = false, onLogout }: { collapsed?: boolean; onLogout: () => void }) {
  const { t } = useTranslation()
  const user = useAuthStore(selectCurrentUser)

  const displayName = user?.displayName || user?.username || ''

  return (
    <div className="border-t border-border p-2">
      <DropdownMenu>
        <SimpleTooltip content={collapsed ? displayName : undefined} side="right">
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className={cn(
                'h-auto w-full justify-between p-1.5 text-left font-normal',
                collapsed && 'md:justify-center',
              )}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar className="h-7 w-7">
                  <AvatarFallback className="bg-primary text-2xs font-semibold text-primary-foreground">
                    {getInitials(displayName)}
                  </AvatarFallback>
                </Avatar>
                <div className={cn('flex min-w-0 flex-col', collapsed && 'md:hidden')}>
                  <span className="truncate text-sm font-medium leading-tight text-foreground">{displayName}</span>
                  <span className="text-xs text-muted-foreground leading-tight">
                    {user ? getRoleLabel(t, user.role) : ''}
                  </span>
                </div>
              </div>
              <ChevronsUpDown size={14} className={cn('shrink-0 text-muted-foreground', collapsed && 'md:hidden')} />
            </Button>
          </DropdownMenuTrigger>
        </SimpleTooltip>

        <DropdownMenuContent
          side="top"
          align="start"
          className={cn(
            'rounded-lg p-1 text-sm',
            collapsed ? 'w-52' : 'w-[var(--radix-dropdown-menu-trigger-width)] min-w-52',
          )}
        >
          <DropdownMenuItem asChild className="gap-2.5 rounded-md text-sm">
            <Link to={ROUTES.profile}>
              <UserIcon size={16} />
              <span>{t('common.profile')}</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={onLogout}
            className="gap-2.5 rounded-md text-sm text-destructive focus:bg-destructive/10 focus:text-destructive"
          >
            <LogOut size={16} />
            <span>{t('common.logout')}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
