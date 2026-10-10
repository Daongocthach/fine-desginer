import { HtmlWidget } from './HtmlWidget'
import { ButtonWidget } from './ButtonWidget'
import { BarChartWidget } from './BarChartWidget'
import { LineChartWidget, AreaChartWidget } from './LineChartWidget'
import { PieChartWidget, DonutChartWidget } from './PieChartWidget'
import { ScatterChartWidget } from './ScatterChartWidget'
import { GaugeWidget } from './GaugeWidget'
import { ImageWidget, ImageChangerWidget } from './ImageWidget'
import { IndicatorWidget } from './IndicatorWidget'
import { ShapeWidget } from './ShapeWidget'
import { TextWidget } from './TextWidget'
import {
  DateTimeWidget,
  DurationDisplayWidget,
  IconWidget,
  LinearGaugeWidget,
  NumericValueWidget,
  PanelWidget,
  ProgressBarWidget,
  QualityDisplayWidget,
} from './DashboardWidgets'
import {
  CheckboxGroupWidget,
  CheckboxWidget,
  NavigationButtonWidget,
  NumericInputWidget,
  RadioGroupWidget,
  RadioWidget,
  RockerButtonWidget,
  SelectWidget,
  SliderWidget,
  SwitchWidget,
  TextInputWidget,
  ToggleButtonWidget,
} from './ControlWidgets'
import { AlarmInfoWidget, AlarmListWidget, TagTableWidget } from './DataWidgets'
import { DataTableWidget } from './DataTableWidget'
import { IndustrialWidget, PipeWidget, TankWidget } from './IndustrialWidgets'
import { LanguageSelectorWidget } from './LanguageSelectorWidget'
import { OpcUaDashboardWidget } from './OpcUaDashboardWidget'
import { PopupWidget } from './PopupWidget'
import type { WidgetComponent } from '../types'

/** Registry is keyed by the server catalog type. Unknown custom types use the fallback. */
export const widgetRegistry: Record<string, WidgetComponent> = {
  HTML: HtmlWidget,
  TEXT: TextWidget,
  text: TextWidget,
  BUTTON: ButtonWidget,
  button: ButtonWidget,
  IMAGE: ImageWidget,
  IMAGE_CHANGER: ImageChangerWidget,
  image: ImageWidget,
  RECTANGLE: ShapeWidget,
  rectangle: ShapeWidget,
  ELLIPSE: ShapeWidget,
  ellipse: ShapeWidget,
  TRIANGLE: ShapeWidget,
  LINE: ShapeWidget,
  line: ShapeWidget,
  INDICATOR: IndicatorWidget,
  indicator: IndicatorWidget,
  LED: IndicatorWidget,
  led: IndicatorWidget,
  GAUGE: GaugeWidget,
  gauge: GaugeWidget,
  CHART: BarChartWidget,
  chart: BarChartWidget,
  NUMERIC_VALUE: NumericValueWidget,
  ICON: IconWidget,
  icon: IconWidget,
  POPUP: PopupWidget,
  popup: PopupWidget,
  PANEL: PanelWidget,
  GROUP: PanelWidget,
  PROGRESS_BAR: ProgressBarWidget,
  DATETIME: DateTimeWidget,
  DURATION_DISPLAY: DurationDisplayWidget,
  LINEAR_GAUGE: LinearGaugeWidget,
  QUALITY_DISPLAY: QualityDisplayWidget,
  PUSH_BUTTON: ButtonWidget,
  TOGGLE_BUTTON: ToggleButtonWidget,
  SWITCH: SwitchWidget,
  NUMERIC_INPUT: NumericInputWidget,
  TEXT_INPUT: TextInputWidget,
  SELECT: SelectWidget,
  RADIO: RadioWidget,
  radio: RadioWidget,
  RADIO_GROUP: RadioGroupWidget,
  CHECKBOX: CheckboxWidget,
  checkbox: CheckboxWidget,
  CHECKBOX_GROUP: CheckboxGroupWidget,
  ROCKER_BUTTON: RockerButtonWidget,
  SLIDER: SliderWidget,
  NAVIGATION_BUTTON: NavigationButtonWidget,
  POPUP_BUTTON: NavigationButtonWidget,
  LANGUAGE_SELECTOR: LanguageSelectorWidget,
  REALTIME_TREND: LineChartWidget,
  AREA_CHART: AreaChartWidget,
  PIE_CHART: PieChartWidget,
  DONUT_CHART: DonutChartWidget,
  SCATTER_CHART: ScatterChartWidget,
  ALARM_LIST: AlarmListWidget,
  ALARM_INFO: AlarmInfoWidget,
  TAG_TABLE: TagTableWidget,
  DATA_TABLE: DataTableWidget,
  OPC_UA_DASHBOARD: OpcUaDashboardWidget,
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
