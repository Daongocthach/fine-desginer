export default function WidgetWrapper({ children, selected = false }) {
  return <div className={selected ? 'widget-wrapper selected' : 'widget-wrapper'}>{children}</div>
}
