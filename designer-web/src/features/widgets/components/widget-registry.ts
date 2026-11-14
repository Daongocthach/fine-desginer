import { HtmlWidget } from './HtmlWidget'
import { ButtonWidget } from './ButtonWidget'
import { BarChartWidget } from './BarChartWidget'
import { LineChartWidget, AreaChartWidget } from './LineChartWidget'
import { PieChartWidget, DonutChartWidget } from './PieChartWidget'
import { ScatterChartWidget } from './ScatterChartWidget'
import { ImageWidget } from './ImageWidget'
import { Model3DWidget } from './Model3DWidget'
import { ShapeWidget } from './ShapeWidget'
import { TextWidget } from './TextWidget'
import { DateTimeWidget, IconWidget, NumericValueWidget, PanelWidget, ProgressBarWidget } from './DashboardWidgets'
import {
  CheckboxWidget,
  NavigationButtonWidget,
  InputWidget,
  RadioWidget,
  RockerButtonWidget,
  SelectWidget,
  SliderWidget,
  SwitchWidget,
  ToggleButtonWidget,
} from './ControlWidgets'
import { AlarmInfoWidget, AlarmListWidget, TagTableWidget } from './DataWidgets'
import { DataTableWidget } from './DataTableWidget'
import { HttpTableWidget } from './HttpTableWidget'
import { LanguageSelectorWidget } from './LanguageSelectorWidget'
import { PopupWidget } from './PopupWidget'
import { ScreenContainerWidget } from './ScreenContainerWidget'
import { NavMenuWidget } from './NavMenuWidget'
import { RepeaterWidget } from './RepeaterWidget'
import { VideoWidget } from './VideoWidget'
import type { WidgetComponent } from '../types'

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
  TRIANGLE: ShapeWidget,
  LINE: ShapeWidget,
  line: ShapeWidget,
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
  PUSH_BUTTON: ButtonWidget,
  TOGGLE_BUTTON: ToggleButtonWidget,
  SWITCH: SwitchWidget,
  INPUT: InputWidget,
  SELECT: SelectWidget,
  RADIO: RadioWidget,
  radio: RadioWidget,
  CHECKBOX: CheckboxWidget,
  checkbox: CheckboxWidget,
  ROCKER_BUTTON: RockerButtonWidget,
  SLIDER: SliderWidget,
  NAVIGATION_BUTTON: NavigationButtonWidget,
  POPUP_BUTTON: NavigationButtonWidget,
  LANGUAGE_SELECTOR: LanguageSelectorWidget,
  SCREEN_CONTAINER: ScreenContainerWidget,
  NAV_MENU: NavMenuWidget,
  VIDEO: VideoWidget,
  REPEATER: RepeaterWidget,
  REALTIME_TREND: LineChartWidget,
  AREA_CHART: AreaChartWidget,
  PIE_CHART: PieChartWidget,
  DONUT_CHART: DonutChartWidget,
  SCATTER_CHART: ScatterChartWidget,
  ALARM_LIST: AlarmListWidget,
  ALARM_INFO: AlarmInfoWidget,
  TAG_TABLE: TagTableWidget,
  DATA_TABLE: DataTableWidget,
  HTTP_TABLE: HttpTableWidget,
  MODEL_3D: Model3DWidget,
}

export function getWidgetComponent(type: string): WidgetComponent | undefined {
  return widgetRegistry[type] ?? widgetRegistry[type.toUpperCase()]
}
