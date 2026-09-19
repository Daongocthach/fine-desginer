import { useState, type FormEvent, type ReactNode } from 'react'
import { CheckCircle2, KeyRound, Mail, Save, ShieldCheck, User as UserIcon } from 'lucide-react'
import { useAuth } from '../features/auth/use-auth'
import DashboardLayout from '../layouts/DashboardLayout'

export default function ProfilePage() {
  const { user, updateUser, changePassword } = useAuth()
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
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
      await updateUser({ displayName: displayName.trim(), email: email.trim() })
      setProfileMessage('Đã cập nhật hồ sơ.')
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Không thể cập nhật hồ sơ.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function submitPassword(event: FormEvent) {
    event.preventDefault()
    setPasswordError('')
    setPasswordMessage('')
    if (newPassword.length < 8) {
      setPasswordError('Mật khẩu mới phải có ít nhất 8 ký tự.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Mật khẩu xác nhận không khớp.')
      return
    }
    setSavingPassword(true)
    try {
      await changePassword(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordMessage('Đã đổi mật khẩu.')
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'Không thể đổi mật khẩu.')
    } finally {
      setSavingPassword(false)
    }
  }

  return (
    <DashboardLayout title="Hồ sơ cá nhân" breadcrumb="Tài khoản > Hồ sơ">
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_0.85fr]">
        <form
          onSubmit={submitProfile}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#0b1424]"
        >
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Thông tin tài khoản</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Chỉ hiển thị các thông tin được lưu trong hệ thống.
            </p>
          </div>
          {profileMessage && <Notice message={profileMessage} />}
          {profileError && <ErrorNotice message={profileError} />}
          <Field label="Họ và tên" icon={<UserIcon size={16} />}>
            <input
              required
              maxLength={100}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Email" icon={<Mail size={16} />}>
            <input
              required
              type="email"
              maxLength={255}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={inputClass}
            />
          </Field>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-[#070d18]">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
              <ShieldCheck size={16} />
              <span>Vai trò</span>
            </div>
            <strong className="mt-2 block text-blue-600 dark:text-blue-400">{user?.role ?? '—'}</strong>
            <span className="mt-1 block text-xs text-slate-500">Vai trò do quản trị viên phân công.</span>
          </div>
          <button disabled={savingProfile} className={primaryButtonClass}>
            <Save size={16} /> {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </form>

        <form
          onSubmit={submitPassword}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#0b1424]"
        >
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
              <KeyRound size={18} /> Đổi mật khẩu
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Mật khẩu mới phải có ít nhất 8 ký tự.</p>
          </div>
          {passwordMessage && <Notice message={passwordMessage} />}
          {passwordError && <ErrorNotice message={passwordError} />}
          <PasswordField
            label="Mật khẩu hiện tại"
            value={currentPassword}
            onChange={setCurrentPassword}
            autoComplete="current-password"
          />
          <PasswordField
            label="Mật khẩu mới"
            value={newPassword}
            onChange={setNewPassword}
            autoComplete="new-password"
          />
          <PasswordField
            label="Xác nhận mật khẩu mới"
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
          />
          <button disabled={savingPassword} className={primaryButtonClass}>
            <KeyRound size={16} /> {savingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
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
