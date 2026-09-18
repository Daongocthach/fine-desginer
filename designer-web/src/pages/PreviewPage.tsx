import { ArrowLeft, Gauge, Maximize2, Settings2 } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function PreviewPage() {
  return (
    <main className="preview-page">
      <header className="preview-header">
        <Link className="icon-button" to="/designer/demo-screen">
          <ArrowLeft size={19} />
        </Link>
        <div>
          <strong>Main Overview</strong>
          <span>Chế độ xem trước</span>
        </div>
        <button className="icon-button">
          <Settings2 size={18} />
        </button>
        <button className="icon-button">
          <Maximize2 size={18} />
        </button>
      </header>
      <section className="preview-board">
        <div className="preview-title">
          <div>
            <p>Smart Factory Line</p>
            <h1>Production Overview</h1>
          </div>
          <span className="status-pill">● Hệ thống hoạt động</span>
        </div>
        <div className="metric-grid">
          {['Line Speed · 85 m/min', 'Output · 1,240 pcs', 'Efficiency · 92%'].map((value) => (
            <article key={value}>
              <Gauge />
              <strong>{value}</strong>
              <p>Dữ liệu minh họa</p>
            </article>
          ))}
        </div>
        <div className="chart-placeholder">
          <div>
            <strong>Biểu đồ sản lượng</strong>
            <p>Khu vực dữ liệu biểu đồ tượng trưng</p>
          </div>
        </div>
      </section>
    </main>
  )
}
