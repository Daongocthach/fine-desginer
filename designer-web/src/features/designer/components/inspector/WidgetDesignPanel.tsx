import { DataTableDesign } from './DataTableDesign'
import { HttpTableDesign } from './HttpTableDesign'
import { Model3DDesign } from './Model3DDesign'
import { GeometrySection } from './widget-design/GeometrySection'
import { AdvancedStyleSection } from './widget-design/AdvancedStyleSection'
import { AdvancedGeometryFields } from './widget-design/DesignFields'
import type { WidgetDesignPanelProps } from './widget-design/widget-design.types'
import { AlarmListDesign } from './widget-design/AlarmListDesign'
import { ButtonDesign } from './widget-design/ButtonDesign'
import { ChartDesign } from './widget-design/ChartDesign'
import { DateTimeDesign } from './widget-design/DateTimeDesign'
import { IconDesign } from './widget-design/IconDesign'
import { ImageDesign } from './widget-design/ImageDesign'
import { InputDesign } from './widget-design/InputDesign'
import { PanelDesign } from './widget-design/PanelDesign'
import { ScreenContainerDesign } from './widget-design/ScreenContainerDesign'
import { NavMenuDesign } from './widget-design/NavMenuDesign'
import { RepeaterDesign } from './widget-design/RepeaterDesign'
import { VideoDesign } from './widget-design/VideoDesign'
import { ProgressDesign } from './widget-design/ProgressDesign'
import { SelectionControlDesign } from './widget-design/SelectionControlDesign'
import { SwitchDesign } from './widget-design/SwitchDesign'
import { TableDesign } from './widget-design/TableDesign'
import { TextDesign } from './widget-design/TextDesign'

export type { WidgetDesignPanelProps } from './widget-design/widget-design.types'

/** Routes widgets to flat Content/type sections, Geometry, then collapsed Advanced. */
export function WidgetDesignPanel(props: WidgetDesignPanelProps) {
  const { widget, widgets, onChange, onConfigChange } = props
  const type = widget.type.toUpperCase()
  switch (type) {
    case 'PANEL':
    case 'GROUP':
    case 'FRAME':
    case 'CONTAINER':
      return <PanelDesign {...props} />
    case 'ICON':
      return <IconDesign {...props} />
    case 'TEXT':
      return <TextDesign {...props} />
    case 'IMAGE':
      return <ImageDesign {...props} />
    case 'BUTTON':
    case 'PUSH_BUTTON':
      return <ButtonDesign {...props} />
    case 'SWITCH':
      return <SwitchDesign {...props} />
    case 'INPUT':
    case 'SELECT':
      return <InputDesign {...props} />
    case 'RADIO':
    case 'CHECKBOX':
      return <SelectionControlDesign {...props} />
    case 'PROGRESS_BAR':
      return <ProgressDesign {...props} />
    case 'CHART':
    case 'REALTIME_TREND':
    case 'AREA_CHART':
    case 'PIE_CHART':
    case 'DONUT_CHART':
    case 'SCATTER_CHART':
      return <ChartDesign {...props} />
    case 'TAG_TABLE':
      return <TableDesign {...props} />
    case 'ALARM_LIST':
      return <AlarmListDesign {...props} />
    case 'HTTP_TABLE':
      return props.projectId ? (
        <HttpTableDesign
          key={widget.id}
          widget={widget}
          projectId={props.projectId}
          onConfigChange={onConfigChange}
          widgets={widgets}
          onChange={onChange}
        />
      ) : (
        <>
          <GeometrySection ratioLock widget={widget} widgets={widgets} onChange={onChange} />
        </>
      )
    case 'DATA_TABLE':
      return props.projectId ? (
        <DataTableDesign
          key={widget.id}
          widget={widget}
          projectId={props.projectId}
          onConfigChange={onConfigChange}
          widgets={widgets}
          onChange={onChange}
        />
      ) : (
        <>
          <GeometrySection ratioLock widget={widget} widgets={widgets} onChange={onChange} />
          <AdvancedStyleSection
            widget={widget}
            onChange={onChange}
            onConfigChange={onConfigChange}
            fill={{ unsetColor: '#ffffff' }}
            radius={{ fallback: 0 }}
          >
            <AdvancedGeometryFields
              widget={widget}
              widgets={widgets}
              onChange={onChange}
              onConfigChange={onConfigChange}
            />
          </AdvancedStyleSection>
        </>
      )
    case 'SCREEN_CONTAINER':
      return <ScreenContainerDesign {...props} />
    case 'NAV_MENU':
      return <NavMenuDesign {...props} />
    case 'VIDEO':
      return <VideoDesign {...props} />
    case 'REPEATER':
      return <RepeaterDesign key={widget.id} {...props} />
    case 'DATETIME':
      return <DateTimeDesign {...props} />
    case 'MODEL_3D':
      return (
        <Model3DDesign
          widget={widget}
          projectId={props.projectId}
          onChange={onChange}
          onConfigChange={onConfigChange}
          widgets={widgets}
        />
      )
    default:
      return null
  }
}
