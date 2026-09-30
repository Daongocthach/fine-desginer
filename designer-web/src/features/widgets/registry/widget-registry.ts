import HtmlWidget from '../components/HtmlWidget'
import type { ComponentType } from 'react'
import type { DesignerWidget } from '@/features/designer/designer.types'
import ButtonWidget from '../components/ButtonWidget'
import ChartWidget from '../components/ChartWidget'
import GaugeWidget from '../components/GaugeWidget'
import ImageWidget, { ImageChangerWidget } from '../components/ImageWidget'
import IndicatorWidget from '../components/IndicatorWidget'
import ShapeWidget from '../components/ShapeWidget'
import TextWidget from '../components/TextWidget'
import {
  DateTimeWidget,
  DurationDisplayWidget,
  IconWidget,
  LinearGaugeWidget,
  NumericValueWidget,
  PanelWidget,
  ProgressBarWidget,
  QualityDisplayWidget,
} from '../components/DashboardWidgets'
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
} from '../components/ControlWidgets'
import { AlarmInfoWidget, AlarmListWidget, RealtimeTrendWidget, TagTableWidget } from '../components/DataWidgets'
import { IndustrialWidget, PipeWidget, TankWidget } from '../components/IndustrialWidgets'
import LanguageSelectorWidget from '../components/LanguageSelectorWidget'
import PopupWidget from '../components/PopupWidget'
import type { ProjectLanguage } from '@/features/projects/project-localization.types'

export interface WidgetComponentProps {
  widget: DesignerWidget
  value?: unknown
  values?: Record<string, unknown>
  runtime?: boolean
  locale?: string
  projectLanguages?: ProjectLanguage[]
  onLocaleChange?: (locale: string) => void
  onNavigate?: (screenId: string) => void
  onClosePopup?: () => void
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
