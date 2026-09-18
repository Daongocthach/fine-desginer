import DesignerCanvas from '../features/designer/components/DesignerCanvas'
import DesignerHeader from '../features/designer/components/DesignerHeader'
import LayerPanel from '../features/designer/components/LayerPanel'
import PropertyPanel from '../features/designer/components/PropertyPanel'
import WidgetLibrary from '../features/designer/components/WidgetLibrary'
import DesignerLayout from '../layouts/DesignerLayout'

export default function DesignerPage() {
  return (
    <DesignerLayout header={<DesignerHeader />}>
      <aside className="tool-panel">
        <WidgetLibrary />
        <LayerPanel />
      </aside>
      <DesignerCanvas />
      <PropertyPanel />
    </DesignerLayout>
  )
}
