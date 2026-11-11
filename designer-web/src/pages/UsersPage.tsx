import { LoadingState } from '@/common/components/feedback'
import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Input } from '@/common/components/ui/input'
import { useAccessRoles, type AccessRole } from '@/features/access-control'
import { filterUsers, manageableRoleCodes, useUsers } from '@/features/users'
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
  const roles = rolesQuery.data ?? NO_ROLES
  // The server refuses the other roles and their accounts (UsersService).
  const manageable = useMemo(() => manageableRoleCodes(currentUser, roles), [currentUser, roles])
  const assignableRoles = useMemo(() => roles.filter((role) => manageable.has(role.code)), [manageable, roles])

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
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        {usersQuery.isError && (
          <Alert variant="destructive" className="p-3 text-sm">
            <AlertDescription className="text-sm">
              {getErrorMessage(usersQuery.error, t('users.loadError'))}
            </AlertDescription>
          </Alert>
        )}
        <Input
          label={t('common.searchLabel')}
          startIcon={<Search size={16} />}
          containerClassName="max-w-md"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('users.searchPlaceholder')}
        />
        {usersQuery.isLoading ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card p-6">
            <LoadingState message={t('users.loading')} className="rounded-none border-0" />
          </div>
        ) : visibleUsers.length === 0 ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card p-6">
            <p className="text-sm text-muted-foreground">{t('users.empty')}</p>
          </div>
        ) : (
          <UsersTable
            users={visibleUsers}
            currentUserId={currentUser?.id}
            canManage={(user) => manageable.has(user.role)}
            onEdit={(user) => setForm({ user })}
            onDelete={setDeletingUser}
          />
        )}
      </div>

      <UserFormDialog
        open={Boolean(form)}
        user={form?.user ?? null}
        roles={assignableRoles}
        onClose={() => setForm(null)}
      />
      <DeleteUserDialog user={deletingUser} onClose={() => setDeletingUser(null)} />
    </DashboardLayout>
  )
}
