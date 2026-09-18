import { BarChart3, Box, Gauge, Image, MousePointer2, Type } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const widgets: Array<[string, LucideIcon]> = [
  ['Văn bản', Type],
  ['Nút bấm', MousePointer2],
  ['Hình ảnh', Image],
  ['Đồng hồ', Gauge],
  ['Biểu đồ', BarChart3],
  ['Khối', Box],
]

export default function WidgetLibrary() {
  return (
    <>
      <p className="panel-label">Thư viện widget</p>
      <div className="widget-grid">
        {widgets.map(([name, Icon]) => (
          <button key={name}>
            <Icon size={20} />
            {name}
          </button>
        ))}
      </div>
    </>
  )
}
