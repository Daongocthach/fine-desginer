import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <main className="auth-page">
      <section className="login-card">
        <p className="accent-text">404</p>
        <h1>Không tìm thấy trang</h1>
        <p className="helper-text centered">Đường dẫn này chưa tồn tại.</p>
        <Link className="button button-accent button-full" to="/projects">
          Về danh sách dự án
        </Link>
      </section>
    </main>
  )
}
