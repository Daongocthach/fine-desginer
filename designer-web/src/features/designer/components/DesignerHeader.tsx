import { ArrowLeft, Play, Redo2, Save, Undo2 } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function DesignerHeader() {
  return (
    <header className="designer-header">
      <Link className="icon-button" to="/projects/smart-factory">
        <ArrowLeft size={19} />
      </Link>
      <div className="designer-title">
        <strong>Main Overview</strong>
        <span>Smart Factory Line</span>
      </div>
      <button className="icon-button" title="Hoàn tác">
        <Undo2 size={18} />
      </button>
      <button className="icon-button" title="Làm lại">
        <Redo2 size={18} />
      </button>
      <Link className="button button-dark" to="/preview/demo-screen">
        <Play size={17} /> Xem trước
      </Link>
      <button className="button button-accent">
        <Save size={17} /> Lưu
      </button>
    </header>
  )
}
