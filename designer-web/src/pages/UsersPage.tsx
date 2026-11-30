import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LoadingState } from '@/common/components/feedback'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { listTable } from '@/common/components/ui/list-table'
import { useAccessRoles, type AccessRole } from '@/features/access-control'
import { ProjectsPagination } from '@/features/projects/components/list/ProjectsPagination'
import { filterUsers, manageableRoleCodes, useUsers } from '@/features/users'
import { DeleteUserDialog } from '@/features/users/components/DeleteUserDialog'
import { UserFormDialog } from '@/features/users/components/UserFormDialog'
import { UsersPageHeader } from '@/features/users/components/UsersPageHeader'
import { UsersTable } from '@/features/users/components/UsersTable'
import { UsersToolbar } from '@/features/users/components/UsersToolbar'
import { usePagination } from '@/hooks/usePagination'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { getErrorMessage } from '@/services/api'
import type { User, UserStatus } from '@/types/user.types'

const NO_USERS: User[] = []
const NO_ROLES: AccessRole[] = []

/** Users (Stitch): status tabs, role filter and search over a paged table in one card. */
export default function UsersPage() {
  const { t } = useTranslation()
  const currentUser = useAuthStore(selectCurrentUser)
  const usersQuery = useUsers()
  const rolesQuery = useAccessRoles()
  const users = usersQuery.data ?? NO_USERS
  const roles = rolesQuery.data ?? NO_ROLES
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<UserStatus | ''>('')
  const [role, setRole] = useState('')
  const [form, setForm] = useState<{ user: User | null } | null>(null)
  const [deletingUser, setDeletingUser] = useState<User | null>(null)
  const visibleUsers = useMemo(() => filterUsers(users, { query, status, role }), [query, role, status, users])
  const pagination = usePagination(visibleUsers)
  const { resetPage } = pagination
  const roleNames = useMemo(() => new Map(roles.map((item) => [item.code, item.name])), [roles])
  // The server refuses the other roles and their accounts (UsersService).
  const manageable = useMemo(() => manageableRoleCodes(currentUser, roles), [currentUser, roles])
  const assignableRoles = useMemo(() => roles.filter((item) => manageable.has(item.code)), [manageable, roles])

  const withReset =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value)
      resetPage()
    }

  return (
    <DashboardLayout contentClassName="projects-ui bg-pj-bg text-pj-fg md:px-8 md:py-6">
      <UsersPageHeader onCreate={() => setForm({ user: null })} />
      <UsersToolbar
        totalCount={users.length}
        status={status}
        onStatusChange={withReset(setStatus)}
        role={role}
        roles={roles}
        onRoleChange={withReset(setRole)}
        search={query}
        onSearchChange={withReset(setQuery)}
      />
      {usersQuery.isError && (
        <Alert variant="destructive" className="mb-4 p-3 text-sm">
          <AlertDescription className="text-sm">
            {getErrorMessage(usersQuery.error, t('users.loadError'))}
          </AlertDescription>
        </Alert>
      )}
      <div className={listTable.container}>
        {usersQuery.isLoading ? (
          <LoadingState message={t('users.loading')} className="rounded-none border-0 py-10" />
        ) : visibleUsers.length === 0 ? (
          <p className="px-4 py-10 text-center text-pj-body text-pj-muted">{t('users.empty')}</p>
        ) : (
          <>
            <div className={listTable.scroll}>
              <UsersTable
                users={pagination.pageItems}
                currentUserId={currentUser?.id}
                roleNames={roleNames}
                canManage={(user) => manageable.has(user.role)}
                onEdit={(user) => setForm({ user })}
                onDelete={setDeletingUser}
              />
            </div>
            <ProjectsPagination pagination={pagination} itemsLabel={t('pagination.users')} />
          </>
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
