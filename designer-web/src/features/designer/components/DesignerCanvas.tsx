import { Box } from 'lucide-react'

export default function DesignerCanvas() {
  return (
    <section className="canvas-area">
      <div className="canvas">
        <div className="selected-widget">
          Production Overview
          <span />
        </div>
        <div className="canvas-placeholder">
          <Box />
          <p>Vùng thiết kế màn hình</p>
          <small>Kéo widget từ bảng bên trái vào đây</small>
        </div>
      </div>
    </section>
  )
}
