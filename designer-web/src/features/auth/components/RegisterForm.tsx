import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { User, Lock, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../use-auth'

export default function RegisterForm() {
  const { t } = useTranslation()
  const { register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (password !== confirmPassword) {
      setError(t('auth.passwordsDoNotMatch'))
      return
    }

    setIsSubmitting(true)
    try {
      await register({ displayName, username, password })
      const destination = (location.state as { from?: string } | null)?.from || '/projects'
      navigate(destination, { replace: true })
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t('auth.registerFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="login-form" onSubmit={handleSubmit}>
      <div className="login-field-group">
        <label htmlFor="register-displayName">{t('auth.fullName')}</label>
        <div className="login-input-wrapper">
          <span className="input-icon-left">
            <User size={18} strokeWidth={1.8} />
          </span>
          <input
            id="register-displayName"
            className="login-input"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={t('auth.enterFullName')}
            type="text"
            autoComplete="name"
            maxLength={100}
            required
          />
        </div>
      </div>

      <div className="login-field-group">
        <label htmlFor="register-username">{t('auth.username')}</label>
        <div className="login-input-wrapper">
          <span className="input-icon-left">
            <User size={18} strokeWidth={1.8} />
          </span>
          <input
            id="register-username"
            className="login-input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={t('auth.enterUsername')}
            type="text"
            autoComplete="username"
            maxLength={100}
            required
          />
        </div>
      </div>

      <div className="login-field-group">
        <label htmlFor="register-password">{t('auth.password')}</label>
        <div className="login-input-wrapper">
          <span className="input-icon-left">
            <Lock size={18} strokeWidth={1.8} />
          </span>
          <input
            id="register-password"
            className="login-input has-right-icon"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('auth.enterPassword')}
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            minLength={3}
            maxLength={72}
            required
          />
          <button
            type="button"
            className="input-icon-right-btn"
            onClick={() => setShowPassword(!showPassword)}
            title={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
            aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
          >
            {showPassword ? <Eye size={18} strokeWidth={1.8} /> : <EyeOff size={18} strokeWidth={1.8} />}
          </button>
        </div>
      </div>

      <div className="login-field-group">
        <label htmlFor="register-confirm-password">{t('auth.confirmPassword')}</label>
        <div className="login-input-wrapper">
          <span className="input-icon-left">
            <Lock size={18} strokeWidth={1.8} />
          </span>
          <input
            id="register-confirm-password"
            className="login-input has-right-icon"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder={t('auth.enterConfirmPassword')}
            type={showConfirmPassword ? 'text' : 'password'}
            autoComplete="new-password"
            minLength={3}
            maxLength={72}
            required
          />
          <button
            type="button"
            className="input-icon-right-btn"
            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
            title={showConfirmPassword ? t('auth.hidePassword') : t('auth.showPassword')}
            aria-label={showConfirmPassword ? t('auth.hidePassword') : t('auth.showPassword')}
          >
            {showConfirmPassword ? <Eye size={18} strokeWidth={1.8} /> : <EyeOff size={18} strokeWidth={1.8} />}
          </button>
        </div>
      </div>

      {error && (
        <p className="login-error-alert" role="alert">
          {error}
        </p>
      )}

      <button className="login-submit-btn" disabled={isSubmitting} type="submit">
        {isSubmitting ? t('auth.creatingAccount') : t('auth.createAccount')}
      </button>

      <div className="login-card-footer">
        <span>{t('auth.hasAccount')}</span>
        <Link to="/login" className="login-create-link">
          {t('auth.signIn')}
        </Link>
      </div>
    </form>
  )
}
