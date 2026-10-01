import { HtmlWidget } from './HtmlWidget'
import { ButtonWidget } from './ButtonWidget'
import { ChartWidget } from './ChartWidget'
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
  CheckboxWidget,
  NavigationButtonWidget,
  NumericInputWidget,
  RadioGroupWidget,
  RockerButtonWidget,
  SelectWidget,
  SliderWidget,
  SwitchWidget,
  TextInputWidget,
  ToggleButtonWidget,
} from './ControlWidgets'
import { AlarmInfoWidget, AlarmListWidget, RealtimeTrendWidget, TagTableWidget } from './DataWidgets'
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
  POPUP: PopupWidget,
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
  RADIO_GROUP: RadioGroupWidget,
  CHECKBOX: CheckboxWidget,
  ROCKER_BUTTON: RockerButtonWidget,
  SLIDER: SliderWidget,
  NAVIGATION_BUTTON: NavigationButtonWidget,
  POPUP_BUTTON: NavigationButtonWidget,
  LANGUAGE_SELECTOR: LanguageSelectorWidget,
  REALTIME_TREND: RealtimeTrendWidget,
  ALARM_LIST: AlarmListWidget,
  ALARM_INFO: AlarmInfoWidget,
  TAG_TABLE: TagTableWidget,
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
