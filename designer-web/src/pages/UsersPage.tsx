import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useAccessRoles } from '@/features/access-control/use-access-control'
import { getRoleLabel } from '@/utils/role-label'
import { useAuth } from '../features/auth/use-auth'
import { useUserMutations, useUsers } from '../features/users/use-users'
import DashboardLayout from '../layouts/DashboardLayout'
import type { CreateUserPayload, User, UserRole, UserStatus } from '../types/user.types'

const emptyForm: CreateUserPayload = {
  displayName: '',
  username: '',
  password: '',
  role: 'VIEWER',
  status: 'ACTIVE',
}
const emptyUsers: User[] = []

export default function UsersPage() {
  const { t } = useTranslation()
  const { user: currentUser } = useAuth()
  const usersQuery = useUsers()
  const rolesQuery = useAccessRoles()
  const roles = rolesQuery.data ?? []
  const { create, update, remove } = useUserMutations()
  const users = usersQuery.data ?? emptyUsers
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<User | null>(null)
  const [form, setForm] = useState<CreateUserPayload>(emptyForm)
  const [showForm, setShowForm] = useState(false)
  const loading = usersQuery.isLoading
  const usersError =
    usersQuery.error instanceof Error ? usersQuery.error.message : usersQuery.error ? 'Không thể tải người dùng.' : ''
  const saving = create.isPending || update.isPending
  const [error, setError] = useState('')

  // Delete user alert dialog state
  const [deletingUser, setDeletingUser] = useState<User | null>(null)
  const isDeletingUser = remove.isPending

  const visibleUsers = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return users
    return users.filter((user) =>
      `${user.displayName} ${user.username} ${user.role}`.toLowerCase().includes(normalized),
    )
  }, [query, users])

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setError('')
    setShowForm(true)
  }

  function openEdit(user: User) {
    setEditing(user)
    setForm({
      displayName: user.displayName,
      username: user.username,
      password: '',
      role: user.role,
      status: user.status,
    })
    setError('')
    setShowForm(true)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      if (editing) {
        const payload = { ...form, password: form.password || undefined }
        await update.mutateAsync({ id: editing.id, payload })
      } else {
        await create.mutateAsync(form)
      }
      setShowForm(false)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể lưu người dùng.')
    }
  }

  async function confirmDeleteUser() {
    if (!deletingUser) return
    setError('')
    try {
      await remove.mutateAsync(deletingUser.id)
      setDeletingUser(null)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể xóa người dùng.')
    }
  }

  return (
    <DashboardLayout
      title={t('users.title')}
      breadcrumb={t('users.breadcrumb')}
      action={
        <Button onClick={openCreate} size="sm">
          <Plus size={16} /> {t('users.addBtn')}
        </Button>
      }
    >
      <div className="space-y-5">
        {(error || usersError) && (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-800/50 dark:bg-rose-950/50 dark:text-rose-400"
          >
            {error || usersError}
          </p>
        )}
        <div className="relative max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground z-10" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('users.searchPlaceholder')}
            className="pl-9"
          />
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1424]">
          {loading ? (
            <p className="p-6 text-sm text-slate-500 dark:text-slate-400">{t('users.loading')}</p>
          ) : visibleUsers.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 dark:text-slate-400">{t('users.empty')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-[#0d192c] dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3">{t('users.columns.user')}</th>
                    <th className="px-5 py-3">{t('users.columns.role')}</th>
                    <th className="px-5 py-3">{t('users.columns.status')}</th>
                    <th className="px-5 py-3 text-right">{t('users.columns.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {visibleUsers.map((user) => (
                    <tr
                      key={user.id}
                      className="text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-4">
                        <strong className="block text-slate-900 dark:text-white">{user.displayName}</strong>
                        <span className="text-xs text-slate-500">{user.username}</span>
                      </td>
                      <td className="px-5 py-4">
                        <RoleBadge role={user.role} />
                      </td>
                      <td className="px-5 py-4">
                        <Badge variant={user.status === 'ACTIVE' ? 'active' : 'offline'}>
                          <span
                            className={cn(
                              'w-1.5 h-1.5 rounded-full',
                              user.status === 'ACTIVE' ? 'bg-[#10b981]' : 'bg-[#94a3b8]',
                            )}
                          />
                          <span>{user.status === 'ACTIVE' ? t('users.active') : t('users.inactive')}</span>
                        </Badge>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="icon-sm"
                            aria-label={t('users.editAria', { username: user.username })}
                            onClick={() => openEdit(user)}
                          >
                            <Pencil size={14} />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon-sm"
                            disabled={user.id === currentUser?.id}
                            aria-label={t('users.deleteAria', { username: user.username })}
                            onClick={() => setDeletingUser(user)}
                            className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={submit}
            className="w-full max-w-lg space-y-4 rounded-xl border border-border bg-card text-card-foreground p-6 shadow-2xl"
          >
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                {editing ? t('users.modal.editTitle') : t('users.modal.createTitle')}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{t('users.modal.subtitle')}</p>
            </div>
            <FormField label={t('users.modal.nameLabel')} required>
              <Input
                required
                maxLength={100}
                value={form.displayName}
                onChange={(event) => setForm({ ...form, displayName: event.target.value })}
              />
            </FormField>
            <FormField label={t('users.modal.usernameLabel')} required>
              <Input
                required
                type="text"
                autoComplete="username"
                maxLength={100}
                value={form.username}
                onChange={(event) => setForm({ ...form, username: event.target.value })}
              />
            </FormField>
            <FormField
              label={editing ? t('users.modal.newPasswordLabel') : t('users.modal.passwordLabel')}
              required={!editing}
            >
              <Input
                required={!editing}
                minLength={3}
                maxLength={72}
                type="password"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label={t('users.modal.roleLabel')}>
                <Select value={form.role} onValueChange={(val) => setForm({ ...form, role: val as UserRole })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((role) => (
                      <SelectItem key={role.id} value={role.code}>
                        {getRoleLabel(t, role.code, role.name)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label={t('users.modal.statusLabel')}>
                <Select value={form.status} onValueChange={(val) => setForm({ ...form, status: val as UserStatus })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">{t('users.active')}</SelectItem>
                    <SelectItem value="INACTIVE">{t('users.inactive')}</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>
            <div className="flex justify-end gap-3 border-t border-border pt-4">
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                {t('common.cancel')}
              </Button>
              <Button disabled={saving}>
                {saving ? t('users.modal.saving') : editing ? t('users.modal.updateBtn') : t('users.modal.createBtn')}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Delete User Confirmation Alert Dialog */}
      <AlertDialog open={Boolean(deletingUser)} onOpenChange={(open) => !open && setDeletingUser(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-rose-600 dark:text-rose-400">
              {t('users.deleteModal.title')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('users.deleteModal.description', {
                name: deletingUser?.displayName || deletingUser?.username,
                username: deletingUser?.username,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingUser}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void confirmDeleteUser()
              }}
              disabled={isDeletingUser}
              className="bg-rose-600 hover:bg-rose-500 text-white"
            >
              {isDeletingUser ? t('users.deleteModal.deleting') : t('users.deleteModal.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  )
}

function FormField({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label required={required}>{label}</Label>
      {children}
    </div>
  )
}

function RoleBadge({ role }: { role: UserRole }) {
  const { t } = useTranslation()
  const variant =
    role === 'ADMIN' ? 'default' : role === 'ENGINEER' ? 'info' : role === 'OPERATOR' ? 'warning' : 'secondary'
  return <Badge variant={variant}>{getRoleLabel(t, role)}</Badge>
}
