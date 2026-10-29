import type { ReactNode } from 'react'
import { DesignGroup } from './DesignGroup'
import { DataTableDesign } from './DataTableDesign'
import { Model3DDesign } from './Model3DDesign'
import { EffectsSection } from './FigmaDesignSections'
import { LayoutBlocks, StandardStyleGroup } from './StandardGroups'
import type { WidgetDesignPanelProps } from './widget-design/widget-design.types'
import { AlarmListDesign } from './widget-design/AlarmListDesign'
import { ButtonDesign } from './widget-design/ButtonDesign'
import { ChartDesign } from './widget-design/ChartDesign'
import { DateTimeDesign } from './widget-design/DateTimeDesign'
import { IconDesign } from './widget-design/IconDesign'
import { ImageDesign } from './widget-design/ImageDesign'
import { InputDesign } from './widget-design/InputDesign'
import { PanelDesign } from './widget-design/PanelDesign'
import { ProgressDesign } from './widget-design/ProgressDesign'
import { SelectionControlDesign } from './widget-design/SelectionControlDesign'
import { SwitchDesign } from './widget-design/SwitchDesign'
import { TableDesign } from './widget-design/TableDesign'
import { TextDesign } from './widget-design/TextDesign'

export type { WidgetDesignPanelProps } from './widget-design/widget-design.types'

/**
 * Design tab of one widget in four main groups (`DesignGroup`):
 * Content → Layout → Style → Effects & advanced (collapsed). Shared sections
 * render as titled blocks of their group, and each widget type only shows the
 * groups, blocks and rows it really uses.
 */
export function WidgetDesignPanel(props: WidgetDesignPanelProps) {
  const { widget, widgets, onChange, onConfigChange } = props
  const type = widget.type.toUpperCase()
  const layout = (extra?: ReactNode) => (
    <LayoutBlocks widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} extra={extra} />
  )
  const effects = <EffectsSection widget={widget} onConfigChange={onConfigChange} />
  switch (type) {
    case 'PANEL':
    case 'GROUP':
    case 'FRAME':
    case 'CONTAINER':
      return <PanelDesign {...props} layout={layout()} effects={effects} />
    case 'ICON':
      return <IconDesign {...props} layout={layout()} effects={effects} />
    case 'TEXT':
      return <TextDesign {...props} layout={layout()} effects={effects} />
    case 'IMAGE':
      return <ImageDesign {...props} layout={layout()} effects={effects} />
    case 'BUTTON':
    case 'PUSH_BUTTON':
      return <ButtonDesign {...props} layout={layout()} effects={effects} />
    case 'SWITCH':
      return <SwitchDesign {...props} layout={layout()} effects={effects} />
    case 'INPUT':
    case 'SELECT':
      return <InputDesign {...props} layout={layout()} effects={effects} />
    case 'RADIO':
    case 'CHECKBOX':
      return <SelectionControlDesign {...props} layout={layout()} effects={effects} />
    case 'PROGRESS_BAR':
      return <ProgressDesign {...props} layout={layout()} effects={effects} />
    case 'CHART':
    case 'REALTIME_TREND':
    case 'AREA_CHART':
    case 'PIE_CHART':
    case 'DONUT_CHART':
    case 'SCATTER_CHART':
      return <ChartDesign {...props} layout={layout()} effects={effects} />
    case 'TAG_TABLE':
      return <TableDesign {...props} layout={layout()} effects={effects} />
    case 'ALARM_LIST':
      return <AlarmListDesign {...props} layout={layout()} effects={effects} />
    case 'DATA_TABLE':
      return props.projectId ? (
        <DataTableDesign
          key={widget.id}
          widget={widget}
          projectId={props.projectId}
          onConfigChange={onConfigChange}
          layout={layout()}
          appearance={
            <StandardStyleGroup
              widget={widget}
              onChange={onChange}
              onConfigChange={onConfigChange}
              fill={{ unsetColor: '#ffffff' }}
              radius={{ fallback: 0 }}
            />
          }
          effects={effects}
        />
      ) : (
        <DesignGroup kind="layout">{layout()}</DesignGroup>
      )
    case 'DATETIME':
      return <DateTimeDesign {...props} layout={layout()} effects={effects} />
    case 'MODEL_3D':
      return (
        <Model3DDesign
          widget={widget}
          projectId={props.projectId}
          onChange={onChange}
          onConfigChange={onConfigChange}
          layout={layout()}
          appearance={
            <StandardStyleGroup
              widget={widget}
              onChange={onChange}
              onConfigChange={onConfigChange}
              fill={{ unsetColor: 'transparent' }}
              radius={{ fallback: 0 }}
            />
          }
          effects={effects}
        />
      )
    default:
      return null
  }
}
