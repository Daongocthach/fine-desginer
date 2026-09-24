import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { User, Lock, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../use-auth'

export default function LoginForm() {
  const { t } = useTranslation()
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      await login({ username, password })
      const destination = (location.state as { from?: string } | null)?.from || '/projects'
      navigate(destination, { replace: true })
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t('auth.loginFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="login-form" onSubmit={handleSubmit}>
      <div className="login-field-group">
        <label htmlFor="login-username">{t('auth.username')}</label>
        <div className="login-input-wrapper">
          <span className="input-icon-left">
            <User size={18} strokeWidth={1.8} />
          </span>
          <input
            id="login-username"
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
        <label htmlFor="login-password">{t('auth.password')}</label>
        <div className="login-input-wrapper">
          <span className="input-icon-left">
            <Lock size={18} strokeWidth={1.8} />
          </span>
          <input
            id="login-password"
            className="login-input has-right-icon"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('auth.enterPassword')}
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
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

      {error && (
        <p className="login-error-alert" role="alert">
          {error}
        </p>
      )}

      <button className="login-submit-btn" disabled={isSubmitting} type="submit">
        {isSubmitting ? t('auth.signingIn') : t('auth.signIn')}
      </button>

      <div className="login-card-footer">
        <span>{t('auth.noAccount')}</span>
        <Link to="/register" className="login-create-link">
          {t('auth.createAccount')}
        </Link>
      </div>
    </form>
  )
}
