import { UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../use-auth'

export default function RegisterForm() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      await register({ displayName, email, password })
      navigate('/profile', { replace: true })
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Đăng ký thất bại')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="form-stack" onSubmit={handleSubmit}>
      <label>
        Họ tên
        <input
          className="field field-dark"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          maxLength={100}
          placeholder="Nguyễn Văn A"
          required
        />
      </label>
      <label>
        Email
        <input
          className="field field-dark"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="name@example.com"
          type="email"
          required
        />
      </label>
      <label>
        Mật khẩu
        <input
          className="field field-dark"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          minLength={8}
          maxLength={72}
          type="password"
          placeholder="Tối thiểu 8 ký tự"
          required
        />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button button-accent button-full" disabled={isSubmitting} type="submit">
        <UserPlus size={18} /> {isSubmitting ? 'Đang tạo tài khoản...' : 'Tạo tài khoản'}
      </button>
      <p className="auth-switch">
        Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
      </p>
    </form>
  )
}
