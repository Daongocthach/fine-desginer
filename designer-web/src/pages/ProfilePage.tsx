import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, KeyRound, Mail, Save, ShieldCheck, User as UserIcon } from 'lucide-react'
import { useAuth } from '../features/auth/use-auth'
import DashboardLayout from '../layouts/DashboardLayout'

export default function ProfilePage() {
  const { t } = useTranslation()
  const { user, updateUser, changePassword } = useAuth()
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [profileMessage, setProfileMessage] = useState('')
  const [passwordMessage, setPasswordMessage] = useState('')
  const [profileError, setProfileError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)

  async function submitProfile(event: FormEvent) {
    event.preventDefault()
    setProfileError('')
    setProfileMessage('')
    setSavingProfile(true)
    try {
      await updateUser({ displayName: displayName.trim() })
      setProfileMessage(t('profile.profileSuccess'))
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : t('profile.profileError'))
    } finally {
      setSavingProfile(false)
    }
  }

  async function submitPassword(event: FormEvent) {
    event.preventDefault()
    setPasswordError('')
    setPasswordMessage('')
    if (newPassword.length < 8) {
      setPasswordError(t('profile.passwordMinLength'))
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(t('profile.passwordMismatch'))
      return
    }
    setSavingPassword(true)
    try {
      await changePassword(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordMessage(t('profile.passwordSuccess'))
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : t('profile.passwordError'))
    } finally {
      setSavingPassword(false)
    }
  }

  return (
    <DashboardLayout title={t('profile.title')} breadcrumb={t('profile.breadcrumb')}>
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_0.85fr]">
        <form
          onSubmit={submitProfile}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#0b1424]"
        >
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('profile.accountInfo')}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {t('profile.accountInfoSubtitle')}
            </p>
          </div>
          {profileMessage && <Notice message={profileMessage} />}
          {profileError && <ErrorNotice message={profileError} />}
          <Field label={t('profile.fullName')} icon={<UserIcon size={16} />}>
            <input
              required
              maxLength={100}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label={t('profile.email')} icon={<Mail size={16} />}>
            <input
              type="email"
              value={user?.email ?? ''}
              disabled
              readOnly
              className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 cursor-not-allowed dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400 select-none"
            />
            <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">
              {t('profile.emailImmutable')}
            </span>
          </Field>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-[#070d18]">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
              <ShieldCheck size={16} />
              <span>{t('profile.role')}</span>
            </div>
            <strong className="mt-2 block text-blue-600 dark:text-blue-400">{user?.role ?? '—'}</strong>
            <span className="mt-1 block text-xs text-slate-500">Vai trò do quản trị viên phân công.</span>
          </div>
          <button disabled={savingProfile} className={primaryButtonClass}>
            <Save size={16} /> {savingProfile ? t('profile.saving') : t('profile.saveProfile')}
          </button>
        </form>

        <form
          onSubmit={submitPassword}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#0b1424]"
        >
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
              <KeyRound size={18} /> {t('profile.changePassword')}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('profile.passwordMinLength')}</p>
          </div>
          {passwordMessage && <Notice message={passwordMessage} />}
          {passwordError && <ErrorNotice message={passwordError} />}
          <PasswordField
            label={t('profile.currentPassword')}
            value={currentPassword}
            onChange={setCurrentPassword}
            autoComplete="current-password"
          />
          <PasswordField
            label={t('profile.newPassword')}
            value={newPassword}
            onChange={setNewPassword}
            autoComplete="new-password"
          />
          <PasswordField
            label={t('profile.confirmPassword')}
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
          />
          <button disabled={savingPassword} className={primaryButtonClass}>
            <KeyRound size={16} /> {savingPassword ? t('profile.saving') : t('profile.submitChangePassword')}
          </button>
        </form>
      </div>
    </DashboardLayout>
  )
}

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-blue-500 dark:border-slate-800 dark:bg-[#070d18] dark:text-slate-200'
const primaryButtonClass =
  'inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold !text-white transition hover:bg-primary/90 disabled:opacity-50'

function Field({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  return (
    <label className="block space-y-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
      <span className="flex items-center gap-2">
        {icon}
        {label}
      </span>
      {children}
    </label>
  )
}

function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: string
}) {
  return (
    <label className="block space-y-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
      <span>{label}</span>
      <input
        required
        type="password"
        maxLength={72}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        className={inputClass}
      />
    </label>
  )
}

function Notice({ message }: { message: string }) {
  return (
    <p className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/50 dark:text-emerald-400">
      <CheckCircle2 size={17} />
      {message}
    </p>
  )
}

function ErrorNotice({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-800/50 dark:bg-rose-950/50 dark:text-rose-400"
    >
      {message}
    </p>
  )
}
