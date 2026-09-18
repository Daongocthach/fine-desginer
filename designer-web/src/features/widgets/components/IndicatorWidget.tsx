export default function IndicatorWidget({ active = true }) {
  return <span>{active ? '● Đang hoạt động' : '○ Đã dừng'}</span>
}
