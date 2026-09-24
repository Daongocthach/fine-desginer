import HtmlWidget from '../components/HtmlWidget'
import type { ComponentType } from 'react'
import type { DesignerWidget } from '@/features/designer/designer.types'
import ButtonWidget from '../components/ButtonWidget'
import ChartWidget from '../components/ChartWidget'
import GaugeWidget from '../components/GaugeWidget'
import ImageWidget from '../components/ImageWidget'
import IndicatorWidget from '../components/IndicatorWidget'
import ShapeWidget from '../components/ShapeWidget'
import TextWidget from '../components/TextWidget'
import {
  DateTimeWidget,
  IconWidget,
  NumericValueWidget,
  PanelWidget,
  ProgressBarWidget,
} from '../components/DashboardWidgets'
import {
  NavigationButtonWidget,
  NumericInputWidget,
  SliderWidget,
  SwitchWidget,
  ToggleButtonWidget,
} from '../components/ControlWidgets'
import { AlarmListWidget, RealtimeTrendWidget, TagTableWidget } from '../components/DataWidgets'
import { IndustrialWidget, PipeWidget, TankWidget } from '../components/IndustrialWidgets'

export interface WidgetComponentProps {
  widget: DesignerWidget
  value?: unknown
  values?: Record<string, unknown>
  onNavigate?: (screenId: string) => void
}

export type WidgetComponent = ComponentType<WidgetComponentProps>

/** Registry is keyed by the server catalog type. Unknown custom types use the fallback. */
export const widgetRegistry: Record<string, WidgetComponent> = {
  HTML: HtmlWidget,
  TEXT: TextWidget,
  text: TextWidget,
  BUTTON: ButtonWidget,
  button: ButtonWidget,
  IMAGE: ImageWidget,
  image: ImageWidget,
  RECTANGLE: ShapeWidget,
  rectangle: ShapeWidget,
  ELLIPSE: ShapeWidget,
  ellipse: ShapeWidget,
  LINE: ShapeWidget,
  line: ShapeWidget,
  INDICATOR: IndicatorWidget,
  indicator: IndicatorWidget,
  LED: IndicatorWidget,
  led: IndicatorWidget,
  GAUGE: GaugeWidget,
  gauge: GaugeWidget,
  CHART: ChartWidget,
  chart: ChartWidget,
  NUMERIC_VALUE: NumericValueWidget,
  ICON: IconWidget,
  PANEL: PanelWidget,
  GROUP: PanelWidget,
  PROGRESS_BAR: ProgressBarWidget,
  DATETIME: DateTimeWidget,
  PUSH_BUTTON: ButtonWidget,
  TOGGLE_BUTTON: ToggleButtonWidget,
  SWITCH: SwitchWidget,
  NUMERIC_INPUT: NumericInputWidget,
  SLIDER: SliderWidget,
  NAVIGATION_BUTTON: NavigationButtonWidget,
  POPUP_BUTTON: NavigationButtonWidget,
  REALTIME_TREND: RealtimeTrendWidget,
  ALARM_LIST: AlarmListWidget,
  TAG_TABLE: TagTableWidget,
  MOTOR: IndustrialWidget,
  PUMP: IndustrialWidget,
  VALVE: IndustrialWidget,
  CONVEYOR: IndustrialWidget,
  FAN: IndustrialWidget,
  SENSOR: IndustrialWidget,
  HEATER: IndustrialWidget,
  CIRCUIT_BREAKER: IndustrialWidget,
  TANK: TankWidget,
  PIPE: PipeWidget,
}

export function getWidgetComponent(type: string): WidgetComponent | undefined {
  return widgetRegistry[type] ?? widgetRegistry[type.toUpperCase()]
}
