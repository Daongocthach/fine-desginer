import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { SearchField } from '@/common/components/SearchField'
import type { AccessRole } from '@/features/access-control/types'
import type { UserStatus } from '@/types/user.types'
import { cn } from '@/utils/cn'
import { getRoleLabel } from '@/utils/role-label'

const ALL_ROLES = '__all__'

const STATUS_TABS: readonly { value: UserStatus | ''; labelKey: string }[] = [
  { value: '', labelKey: 'users.filters.all' },
  { value: 'ACTIVE', labelKey: 'users.filters.active' },
  { value: 'INACTIVE', labelKey: 'users.filters.locked' },
]

interface UsersToolbarProps {
  totalCount: number
  status: UserStatus | ''
  onStatusChange: (status: UserStatus | '') => void
  role: string
  roles: readonly AccessRole[]
  onRoleChange: (role: string) => void
  search: string
  onSearchChange: (value: string) => void
}

/** Status tabs on the left; role filter and search on the right. */
export function UsersToolbar({
  totalCount,
  status,
  onStatusChange,
  role,
  roles,
  onRoleChange,
  search,
  onSearchChange,
}: UsersToolbarProps) {
  const { t } = useTranslation()

  return (
    <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
      <div
        className="flex items-center gap-1 rounded-lg bg-pj-hover p-1"
        role="tablist"
        aria-label={t('users.columns.status')}
      >
        {STATUS_TABS.map((tab) => {
          const selected = tab.value === status
          return (
            <Button
              key={tab.value || 'all'}
              variant="ghost"
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onStatusChange(tab.value)}
              className={cn(
                'h-auto gap-1.5 rounded-md px-3 py-1.5 text-pj-body font-medium active:scale-100',
                selected
                  ? 'bg-pj-surface text-pj-fg shadow-xs hover:bg-pj-surface hover:text-pj-fg'
                  : 'text-pj-muted hover:bg-pj-surface/50 hover:text-pj-fg',
              )}
            >
              <span>{t(tab.labelKey)}</span>
              {tab.value === '' && (
                <span className="rounded bg-pj-accent-soft px-1.5 py-0.5 text-2xs font-semibold leading-none text-pj-accent">
                  {totalCount}
                </span>
              )}
            </Button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs text-pj-muted">{t('users.columns.role')}</span>
          <Select value={role || ALL_ROLES} onValueChange={(value) => onRoleChange(value === ALL_ROLES ? '' : value)}>
            <SelectTrigger
              aria-label={t('users.columns.role')}
              className="h-9 w-auto min-w-[104px] gap-2 rounded-lg border-pj-border bg-pj-surface px-3 text-pj-body text-pj-fg hover:bg-pj-hover"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value={ALL_ROLES}>{t('users.filters.all')}</SelectItem>
              {roles.map((item) => (
                <SelectItem key={item.code} value={item.code}>
                  {getRoleLabel(t, item.code, item.name)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <SearchField
          value={search}
          onChange={onSearchChange}
          placeholder={t('users.searchPlaceholder')}
          hideLabel
          className="w-[280px] max-w-full flex-none"
          inputClassName="h-9 rounded-lg border-pj-border bg-pj-surface text-pj-body text-pj-fg placeholder:text-pj-placeholder focus-visible:border-pj-accent focus-visible:ring-2 focus-visible:ring-pj-accent-soft"
        />
      </div>
    </div>
  )
}
