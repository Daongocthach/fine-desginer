import { LoadingState } from '@/common/components/feedback'
import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { useAccessRoles, type AccessRole } from '@/features/access-control'
import { filterUsers, useUsers } from '@/features/users'
import { DeleteUserDialog } from '@/features/users/components/DeleteUserDialog'
import { UserFormDialog } from '@/features/users/components/UserFormDialog'
import { UsersTable } from '@/features/users/components/UsersTable'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { getErrorMessage } from '@/services/api'
import type { User } from '@/types/user.types'

const NO_USERS: User[] = []
const NO_ROLES: AccessRole[] = []

export default function UsersPage() {
  const { t } = useTranslation()
  const currentUser = useAuthStore(selectCurrentUser)
  const usersQuery = useUsers()
  const rolesQuery = useAccessRoles()
  const users = usersQuery.data ?? NO_USERS
  const [query, setQuery] = useState('')
  const [form, setForm] = useState<{ user: User | null } | null>(null)
  const [deletingUser, setDeletingUser] = useState<User | null>(null)
  const visibleUsers = useMemo(() => filterUsers(users, query), [query, users])

  return (
    <DashboardLayout
      title={t('users.title')}
      breadcrumb={t('users.breadcrumb')}
      action={
        <Button onClick={() => setForm({ user: null })} size="sm">
          <Plus size={16} /> {t('users.addBtn')}
        </Button>
      }
    >
      <div className="space-y-5">
        {usersQuery.isError && (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-800/50 dark:bg-rose-950/50 dark:text-rose-400"
          >
            {getErrorMessage(usersQuery.error, t('users.loadError'))}
          </p>
        )}
        <Input
          label={t('common.searchLabel')}
          startIcon={<Search size={16} />}
          containerClassName="max-w-md"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('users.searchPlaceholder')}
        />
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1424]">
          {usersQuery.isLoading ? (
            <LoadingState message={t('users.loading')} className="rounded-none border-0" />
          ) : visibleUsers.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 dark:text-slate-400">{t('users.empty')}</p>
          ) : (
            <UsersTable
              users={visibleUsers}
              currentUserId={currentUser?.id}
              onEdit={(user) => setForm({ user })}
              onDelete={setDeletingUser}
            />
          )}
        </div>
      </div>

      <UserFormDialog
        open={Boolean(form)}
        user={form?.user ?? null}
        roles={rolesQuery.data ?? NO_ROLES}
        onClose={() => setForm(null)}
      />
      <DeleteUserDialog user={deletingUser} onClose={() => setDeletingUser(null)} />
    </DashboardLayout>
  )
}
