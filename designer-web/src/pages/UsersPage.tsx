import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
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
import { usersApi } from '../api/users.api'
import { useAuth } from '../features/auth/use-auth'
import DashboardLayout from '../layouts/DashboardLayout'
import type { CreateUserPayload, User, UserRole, UserStatus } from '../types/user.types'

const roles: UserRole[] = ['ADMIN', 'ENGINEER', 'OPERATOR', 'VIEWER']
const emptyForm: CreateUserPayload = { displayName: '', email: '', password: '', role: 'VIEWER', status: 'ACTIVE' }

export default function UsersPage() {
  const { t } = useTranslation()
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState<User[]>([])
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<User | null>(null)
  const [form, setForm] = useState<CreateUserPayload>(emptyForm)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Delete user alert dialog state
  const [deletingUser, setDeletingUser] = useState<User | null>(null)
  const [isDeletingUser, setIsDeletingUser] = useState(false)

  useEffect(() => {
    usersApi
      .findAll()
      .then(setUsers)
      .catch((requestError) =>
        setError(requestError instanceof Error ? requestError.message : 'Không thể tải người dùng.'),
      )
      .finally(() => setLoading(false))
  }, [])

  const visibleUsers = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return users
    return users.filter((user) => `${user.displayName} ${user.email} ${user.role}`.toLowerCase().includes(normalized))
  }, [query, users])

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setError('')
    setShowForm(true)
  }

  function openEdit(user: User) {
    setEditing(user)
    setForm({ displayName: user.displayName, email: user.email, password: '', role: user.role, status: user.status })
    setError('')
    setShowForm(true)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (editing) {
        const payload = { ...form, password: form.password || undefined }
        const updated = await usersApi.update(editing.id, payload)
        setUsers((items) => items.map((item) => (item.id === updated.id ? updated : item)))
      } else {
        const created = await usersApi.create(form)
        setUsers((items) => [created, ...items])
      }
      setShowForm(false)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể lưu người dùng.')
    } finally {
      setSaving(false)
    }
  }

  async function confirmDeleteUser() {
    if (!deletingUser) return
    setIsDeletingUser(true)
    setError('')
    try {
      await usersApi.remove(deletingUser.id)
      setUsers((items) => items.filter((item) => item.id !== deletingUser.id))
      setDeletingUser(null)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể xóa người dùng.')
    } finally {
      setIsDeletingUser(false)
    }
  }

  return (
    <DashboardLayout
      title={t('users.title')}
      breadcrumb={t('users.breadcrumb')}
      action={
        <button onClick={openCreate} className={primaryButton}>
          <Plus size={17} /> {t('users.addBtn')}
        </button>
      }
    >
      <div className="space-y-5">
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-800/50 dark:bg-rose-950/50 dark:text-rose-400"
          >
            {error}
          </p>
        )}
        <div className="relative max-w-md">
          <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('users.searchPlaceholder')}
            className={`${inputClass} pl-10`}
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
                        <span className="text-xs text-slate-500">{user.email}</span>
                      </td>
                      <td className="px-5 py-4">
                        <RoleBadge role={user.role} />
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={
                            user.status === 'ACTIVE'
                              ? 'font-medium text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }
                        >
                          {user.status === 'ACTIVE' ? t('users.active') : t('users.inactive')}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            aria-label={t('users.editAria', { email: user.email })}
                            onClick={() => openEdit(user)}
                            className={iconButton}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            disabled={user.id === currentUser?.id}
                            aria-label={t('users.deleteAria', { email: user.email })}
                            onClick={() => setDeletingUser(user)}
                            className={`${iconButton} text-rose-600 dark:text-rose-400 disabled:opacity-30`}
                          >
                            <Trash2 size={16} />
                          </button>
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
            className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#0d1627]"
          >
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {editing ? t('users.modal.editTitle') : t('users.modal.createTitle')}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {t('users.modal.subtitle')}
              </p>
            </div>
            <FormField label={t('users.modal.nameLabel')}>
              <input
                required
                maxLength={100}
                value={form.displayName}
                onChange={(event) => setForm({ ...form, displayName: event.target.value })}
                className={inputClass}
              />
            </FormField>
            <FormField label={t('users.modal.emailLabel')}>
              <input
                required
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                className={inputClass}
              />
            </FormField>
            <FormField label={editing ? t('users.modal.newPasswordLabel') : t('users.modal.passwordLabel')}>
              <input
                required={!editing}
                minLength={8}
                maxLength={72}
                type="password"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                className={inputClass}
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label={t('users.modal.roleLabel')}>
                <select
                  value={form.role}
                  onChange={(event) => setForm({ ...form, role: event.target.value as UserRole })}
                  className={inputClass}
                >
                  {roles.map((role) => (
                    <option key={role}>{role}</option>
                  ))}
                </select>
              </FormField>
              <FormField label={t('users.modal.statusLabel')}>
                <select
                  value={form.status}
                  onChange={(event) => setForm({ ...form, status: event.target.value as UserStatus })}
                  className={inputClass}
                >
                  <option value="ACTIVE">{t('users.active')}</option>
                  <option value="INACTIVE">{t('users.inactive')}</option>
                </select>
              </FormField>
            </div>
            <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button type="button" onClick={() => setShowForm(false)} className={secondaryButton}>
                {t('common.cancel')}
              </button>
              <button disabled={saving} className={primaryButton}>
                {saving ? t('users.modal.saving') : editing ? t('users.modal.updateBtn') : t('users.modal.createBtn')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete User Confirmation Alert Dialog */}
      <AlertDialog open={Boolean(deletingUser)} onOpenChange={(open) => !open && setDeletingUser(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-rose-600 dark:text-rose-400">{t('users.deleteModal.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('users.deleteModal.description', {
                name: deletingUser?.displayName || deletingUser?.email,
                email: deletingUser?.email,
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

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-800 dark:bg-[#070d18] dark:text-slate-200'
const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50 transition-colors'
const secondaryButton =
  'rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
const iconButton =
  'rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 disabled:cursor-not-allowed'

function FormField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
      <span>{label}</span>
      {children}
    </label>
  )
}
function RoleBadge({ role }: { role: UserRole }) {
  return (
    <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300">
      {role}
    </span>
  )
}
