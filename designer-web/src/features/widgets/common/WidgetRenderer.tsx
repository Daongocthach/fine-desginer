import { widgetRegistry } from '../registry/widget-registry'

export default function WidgetRenderer({ widget }) {
  const Component = widgetRegistry[widget.type]
  return Component ? <Component {...widget.props} /> : <div>Widget không tồn tại</div>
}
