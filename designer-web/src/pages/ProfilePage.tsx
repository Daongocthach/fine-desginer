import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AtSign, CheckCircle2, KeyRound, Save, ShieldCheck, User as UserIcon } from 'lucide-react'
import { getRoleLabel } from '@/utils/role-label'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
    if (newPassword.length < 3) {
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
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('profile.accountInfoSubtitle')}</p>
          </div>
          {profileMessage && <Notice message={profileMessage} />}
          {profileError && <ErrorNotice message={profileError} />}
          <Field label={t('profile.fullName')} icon={<UserIcon size={16} />}>
            <Input
              required
              maxLength={100}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </Field>
          <Field label={t('profile.username')} icon={<AtSign size={16} />}>
            <Input
              type="text"
              value={user?.username ?? ''}
              autoComplete="username"
              disabled
              readOnly
              className="cursor-not-allowed select-none opacity-70"
            />
            <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">
              {t('profile.usernameImmutable')}
            </span>
          </Field>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-[#070d18]">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
              <ShieldCheck size={16} />
              <span>{t('profile.role')}</span>
            </div>
            <strong className="mt-2 block text-blue-600 dark:text-blue-400">
              {user ? getRoleLabel(t, user.role) : '—'}
            </strong>
            <span className="mt-1 block text-xs text-slate-500">Vai trò do quản trị viên phân công.</span>
          </div>
          <Button disabled={savingProfile}>
            <Save size={16} /> {savingProfile ? t('profile.saving') : t('profile.saveProfile')}
          </Button>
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
          <Button disabled={savingPassword}>
            <KeyRound size={16} /> {savingPassword ? t('profile.saving') : t('profile.submitChangePassword')}
          </Button>
        </form>
      </div>
    </DashboardLayout>
  )
}

function Field({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="flex items-center gap-2">
        {icon}
        {label}
      </Label>
      {children}
    </div>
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
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input
        required
        type="password"
        maxLength={72}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
      />
    </div>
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
