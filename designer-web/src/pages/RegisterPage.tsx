import RegisterForm from '../features/auth/components/RegisterForm'
import AuthLayout from '../layouts/AuthLayout'

export default function RegisterPage() {
  return (
    <AuthLayout>
      <p className="eyebrow accent-text">Tài khoản mới</p>
      <h1>Đăng ký</h1>
      <RegisterForm />
    </AuthLayout>
  )
}
