import FineLogo from '../components/common/FineLogo'

export default function AuthLayout({ children }) {
  return (
    <main className="auth-page">
      <section className="login-card">
        <div className="brand">
          <FineLogo size={32} />
          <span>FINE Designer</span>
        </div>
        {children}
      </section>
    </main>
  )
}
