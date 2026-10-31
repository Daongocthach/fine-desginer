import { Link } from 'react-router-dom'
import { User as UserIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Avatar, AvatarFallback } from '@/common/components/ui/avatar'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { ROUTES } from '@/constants/routes'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { getInitials } from '@/utils/avatar.utils'
import { cn } from '@/utils/cn'
import { getRoleLabel } from '@/utils/role-label'
import { SETTINGS_INTERACTIVE_ROW_CLASS } from '../constants/settings.constants'
import { SettingsRowChevron } from './SettingsRow'

/** Signed-in account with a link to the profile page. */
export function AccountSummaryCard({ className }: { className?: string }) {
  const { t } = useTranslation()
  const user = useAuthStore(selectCurrentUser)
  const displayName = user?.displayName || user?.username || ''
  const initials = getInitials(displayName, '')
  const accountMeta = [user?.username, user ? getRoleLabel(t, user.role) : ''].filter(Boolean).join(' · ')

  return (
    <Card className={cn('min-w-0 overflow-hidden', className)}>
      <Button asChild variant="ghost" className={cn(SETTINGS_INTERACTIVE_ROW_CLASS, 'gap-4 p-4 sm:p-5')}>
        <Link to={ROUTES.profile}>
          <Avatar aria-hidden="true" className="h-14 w-14 rounded-lg border border-border">
            <AvatarFallback className="rounded-lg bg-secondary font-mono text-lg font-semibold text-foreground">
              {initials || <UserIcon size={24} />}
            </AvatarFallback>
          </Avatar>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lg font-bold text-foreground">{displayName || '—'}</span>
            {accountMeta && <span className="mt-0.5 block truncate text-sm text-muted-foreground">{accountMeta}</span>}
          </span>
          <span className="sr-only">{t('settings.viewProfile')}</span>
          <SettingsRowChevron />
        </Link>
      </Button>
    </Card>
  )
}
