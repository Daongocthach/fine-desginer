import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Mail, Lock, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../use-auth'

export default function LoginForm() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      await login({ email, password })
      const destination = (location.state as { from?: string } | null)?.from || '/projects'
      navigate(destination, { replace: true })
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Đăng nhập thất bại')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="login-form" onSubmit={handleSubmit}>
      <div className="login-field-group">
        <label htmlFor="login-email">Email</label>
        <div className="login-input-wrapper">
          <span className="input-icon-left">
            <Mail size={18} strokeWidth={1.8} />
          </span>
          <input
            id="login-email"
            className="login-input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email"
            type="email"
            autoComplete="email"
            required
          />
        </div>
      </div>

      <div className="login-field-group">
        <label htmlFor="login-password">Password</label>
        <div className="login-input-wrapper">
          <span className="input-icon-left">
            <Lock size={18} strokeWidth={1.8} />
          </span>
          <input
            id="login-password"
            className="login-input has-right-icon"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
          />
          <button
            type="button"
            className="input-icon-right-btn"
            onClick={() => setShowPassword(!showPassword)}
            title={showPassword ? 'Hide password' : 'Show password'}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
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
        {isSubmitting ? 'Signing in...' : 'Sign in'}
      </button>

      <div className="login-card-footer">
        <span>Don't have an account?</span>
        <Link to="/register" className="login-create-link">
          Create account
        </Link>
      </div>
    </form>
  )
}
