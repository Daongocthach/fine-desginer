import {
  Code2,
  Activity,
  BarChart3,
  Bell,
  Blocks,
  ChartArea,
  ChartNoAxesColumnIncreasing,
  ChartSpline,
  Circle,
  CircleDot,
  CheckSquare2,
  Clock3,
  Cog,
  Container,
  DatabaseZap,
  PieChart,
  ScatterChart,
  Factory,
  Fan,
  FileCode,
  Flame,
  Hash,
  Image as ImageIcon,
  ImageDown,
  Lightbulb,
  Languages,
  Minus,
  MousePointerClick,
  ListFilter,
  MoveHorizontal,
  PanelTop,
  PanelsTopLeft,
  RadioTower,
  RotateCw,
  Shapes,
  Square,
  SquareDashed,
  TableProperties,
  ToggleRight,
  TextCursorInput,
  Timer,
  TrendingUp,
  Triangle,
  Type,
  Wind,
  Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { DEFAULT_SVG_ICON_PRESET, svgIconPreset } from '@/features/widgets/constants/svg-icons.constants'
import { DEFAULT_SERIES_COLORS } from '@/features/widgets/utils/chart-series.utils'
import type { ChartSeriesConfig } from '@/features/widgets/types/chart.types'

export const DESIGNER_WIDGET_MIME = 'application/x-fine-widget'
/** Drag payload type of tags dragged from the tag list (see `TagDragPayload`). */
export const DESIGNER_TAG_MIME = 'application/x-fine-tag'

export interface DesignerPaletteItem {
  type: string
  label: string
  /** Unique id when several items insert the same widget type (e.g. the two Symbol sources). */
  paletteId?: string
  /** i18n key of the label (takes precedence over `designer.palette.items.<type>`). */
  labelKey?: string
  description?: string
  /** i18n key of the description; translated at render time (takes precedence over `description`). */
  descriptionKey?: string
  category?: string
  icon?: LucideIcon
  defaultSize?: { width: number; height: number }
  defaultConfig?: Record<string, unknown>
  defaultVisible?: boolean
  /** Set for a saved project component; the canvas inserts the component instead of a widget. */
  symbolId?: string
}

/** Widget type of palette items that stand for a saved project component. */
export const SYMBOL_PALETTE_TYPE = '__SYMBOL__'

/**
 * Streamlined palette: Essential widgets focused on modern dashboard monitoring,
 * basic control, status display, and charts/data.
 */
/** One series of a new chart; the empty name shows as "Series N" until the user types one. */
function chartSeries(index: number, staticValue?: number): ChartSeriesConfig {
  return {
    id: `series_${index}`,
    name: '',
    color: DEFAULT_SERIES_COLORS[(index - 1) % DEFAULT_SERIES_COLORS.length],
    visible: true,
    lineStyle: 'solid',
    ...(staticValue !== undefined ? { staticValue } : {}),
  }
}

/** New pie / donut charts start with three slices, so the legend and the slices list show how they work. */
const PIE_SLICES = [chartSeries(1, 50), chartSeries(2, 30), chartSeries(3, 20)]

export const DEFAULT_PALETTE: readonly DesignerPaletteItem[] = [
  // Basic
  {
    type: 'PANEL',
    label: 'Panel / Card',
    category: 'Basic',
    icon: PanelTop,
    defaultSize: { width: 420, height: 260 },
    defaultConfig: { background: '#ffffff', borderColor: '#dbe3ef', borderWidth: 1, radius: 12, shadowSize: 'sm' },
  },
  {
    type: 'TEXT',
    label: 'Text',
    category: 'Basic',
    icon: Type,
    defaultSize: { width: 180, height: 40 },
    defaultConfig: { text: 'Text', fontSize: 16, fontWeight: 400, align: 'center', verticalAlign: 'middle' },
  },
  {
    type: 'IMAGE',
    label: 'Image',
    category: 'Basic',
    icon: ImageIcon,
    defaultSize: { width: 320, height: 180 },
    defaultConfig: { src: '', objectFit: 'contain' },
  },

  // Shapes
  {
    paletteId: 'SHAPE_SQUARE',
    type: 'RECTANGLE',
    label: 'Square',
    labelKey: 'designer.palette.items.SQUARE',
    category: 'Shapes',
    icon: Square,
    defaultSize: { width: 100, height: 100 },
    defaultConfig: { fill: '#ffffff', stroke: '#dbe3ef' },
  },
  {
    type: 'ELLIPSE',
    label: 'Circle',
    category: 'Shapes',
    icon: Circle,
    defaultSize: { width: 100, height: 100 },
    defaultConfig: { fill: '#ffffff', stroke: '#dbe3ef' },
  },
  {
    type: 'TRIANGLE',
    label: 'Triangle',
    category: 'Shapes',
    icon: Triangle,
    defaultSize: { width: 100, height: 100 },
    defaultConfig: { fill: '#ffffff', stroke: '#dbe3ef' },
  },
  {
    type: 'LINE',
    label: 'Divider',
    category: 'Shapes',
    icon: Minus,
    defaultSize: { width: 220, height: 2 },
    defaultConfig: { stroke: '#dbe3ef', strokeWidth: 2 },
  },

  // Symbol: one ICON widget type, three sources (tintable Lucide glyphs, fixed-color SCADA symbols, SVG code).
  {
    paletteId: 'ICON_LUCIDE',
    type: 'ICON',
    label: 'Lucide Icons',
    labelKey: 'designer.palette.items.LUCIDE_ICONS',
    descriptionKey: 'designer.palette.descriptions.LUCIDE_ICONS',
    category: 'Symbol',
    icon: Shapes,
    defaultSize: { width: 64, height: 64 },
    defaultConfig: { iconSet: 'lucide', icon: 'activity', color: '#2563eb', strokeWidth: 2 },
  },
  {
    paletteId: 'ICON_SCADA',
    type: 'ICON',
    label: 'SCADA Icons',
    labelKey: 'designer.palette.items.SCADA_ICONS',
    descriptionKey: 'designer.palette.descriptions.SCADA_ICONS',
    category: 'Symbol',
    icon: Factory,
    defaultSize: { width: 120, height: 120 },
    defaultConfig: { iconSet: 'scada', symbol: 'centrifugal-pump' },
  },
  {
    paletteId: 'ICON_SVG',
    type: 'ICON',
    label: 'SVG Icons',
    labelKey: 'designer.palette.items.SVG_ICONS',
    descriptionKey: 'designer.palette.descriptions.SVG_ICONS',
    category: 'Symbol',
    icon: FileCode,
    defaultSize: { width: 64, height: 64 },
    defaultConfig: {
      iconSet: 'svg',
      svg: svgIconPreset(DEFAULT_SVG_ICON_PRESET)?.svg ?? '',
      svgPreset: DEFAULT_SVG_ICON_PRESET,
      color: '#2563eb',
    },
  },

  // Controls
  {
    type: 'BUTTON',
    label: 'Button',
    category: 'Controls',
    icon: MousePointerClick,
    defaultSize: { width: 150, height: 48 },
    defaultConfig: { text: 'Button', variant: 'primary' },
  },
  {
    type: 'SWITCH',
    label: 'Switch',
    category: 'Controls',
    icon: ToggleRight,
    defaultSize: { width: 130, height: 48 },
    defaultConfig: { label: 'Enable', value: false },
  },
  {
    type: 'NUMERIC_INPUT',
    label: 'Numeric Input',
    category: 'Controls',
    icon: Hash,
    defaultSize: { width: 160, height: 44 },
    defaultConfig: { value: 50, unit: '%' },
  },
  {
    type: 'TEXT_INPUT',
    label: 'Text Input',
    category: 'Controls',
    icon: TextCursorInput,
    defaultSize: { width: 220, height: 44 },
    defaultConfig: { value: '', placeholder: 'Enter value' },
  },
  {
    type: 'SELECT',
    label: 'Select Box',
    category: 'Controls',
    icon: ListFilter,
    defaultSize: { width: 220, height: 44 },
    defaultConfig: {
      value: 'auto',
      options: [
        { label: 'Automatic', value: 'auto' },
        { label: 'Manual', value: 'manual' },
      ],
    },
  },
  // A single RADIO is not a useful control on its own; the type stays loadable for saved screens.
  {
    type: 'RADIO_GROUP',
    label: 'Radio Group',
    category: 'Controls',
    icon: CircleDot,
    defaultSize: { width: 260, height: 48 },
    defaultConfig: {
      value: 'auto',
      options: [
        { label: 'Automatic', value: 'auto' },
        { label: 'Manual', value: 'manual' },
      ],
    },
  },
  {
    type: 'CHECKBOX',
    label: 'Checkbox',
    category: 'Controls',
    icon: CheckSquare2,
    defaultSize: { width: 160, height: 40 },
    defaultConfig: { label: 'Option', value: false },
  },

  // Display
  {
    type: 'PROGRESS_BAR',
    label: 'Progress Bar',
    category: 'Display',
    icon: ChartNoAxesColumnIncreasing,
    defaultSize: { width: 240, height: 24 },
    defaultConfig: { value: 87, unit: '%', color: '#2563eb' },
  },

  // Data
  {
    type: 'CHART',
    label: 'Bar Chart',
    category: 'Data',
    icon: BarChart3,
    defaultSize: { width: 460, height: 260 },
    // The Bar Chart item draws bars; without chartType the renderer draws a line.
    defaultConfig: { chartType: 'bar', series: [chartSeries(1)] },
  },
  {
    type: 'REALTIME_TREND',
    label: 'Line Chart',
    category: 'Data',
    icon: ChartSpline,
    defaultSize: { width: 500, height: 260 },
    defaultConfig: { series: [chartSeries(1)] },
  },
  {
    type: 'AREA_CHART',
    label: 'Area Chart',
    category: 'Data',
    icon: ChartArea,
    defaultSize: { width: 500, height: 260 },
    defaultConfig: { areaMode: 'standard', series: [chartSeries(1)] },
  },
  {
    type: 'PIE_CHART',
    label: 'Pie Chart',
    category: 'Data',
    icon: PieChart,
    defaultSize: { width: 360, height: 260 },
    defaultConfig: { donutHoleSize: 0, series: PIE_SLICES },
  },
  {
    type: 'DONUT_CHART',
    label: 'Donut Chart',
    category: 'Data',
    icon: CircleDot,
    defaultSize: { width: 360, height: 260 },
    defaultConfig: { donutHoleSize: 0.6, series: PIE_SLICES },
  },
  {
    type: 'SCATTER_CHART',
    label: 'Scatter Chart',
    category: 'Data',
    icon: ScatterChart,
    defaultSize: { width: 460, height: 260 },
    defaultConfig: { series: [chartSeries(1)] },
  },
  {
    // Hand-made table: starts with its columns and no rows (no sample data to clear first).
    type: 'TAG_TABLE',
    label: 'Table',
    category: 'Data',
    icon: TableProperties,
    defaultSize: { width: 420, height: 240 },
    defaultConfig: { title: 'Table', rows: [] },
  },
  {
    // Same widget in tag list mode: one row per project tag, paged by the server.
    paletteId: 'TAG_TABLE_TAG_LIST',
    type: 'TAG_TABLE',
    label: 'Tag Monitor Table',
    labelKey: 'designer.palette.items.TAG_TABLE_TAG_LIST',
    descriptionKey: 'designer.palette.descriptions.TAG_TABLE_TAG_LIST',
    category: 'Data',
    icon: ListFilter,
    defaultSize: { width: 560, height: 320 },
    defaultConfig: { title: 'Tag Monitor', rowSource: 'tags', pageSize: 10 },
  },
  {
    type: 'DATA_TABLE',
    label: 'Database Table',
    category: 'Data',
    icon: DatabaseZap,
    defaultSize: { width: 640, height: 320 },
    // Same defaults as the widget_definitions row (migration 029).
    defaultConfig: {
      title: 'Database Table',
      dataMaxRows: 100,
      dataRefreshMs: 0,
      dataPageSize: 10,
      dataShowSearch: true,
    },
  },
]

/**
 * Extended widgets: specialized industrial / legacy items kept for layout templates
 * and backward compatibility.
 */
export const EXTENDED_PALETTE_ITEMS: readonly DesignerPaletteItem[] = [
  {
    type: 'HTML',
    label: 'HTML',
    category: 'Basic',
    icon: Code2,
    defaultSize: { width: 320, height: 180 },
    defaultConfig: {},
  },
  {
    type: 'IMAGE_CHANGER',
    label: 'Image Changer',
    category: 'Basic',
    icon: ImageDown,
    defaultSize: { width: 200, height: 140 },
    defaultConfig: { src: '', value: 'off', states: [] },
  },
  {
    type: 'POPUP',
    label: 'Popup',
    descriptionKey: 'designer.palette.descriptions.POPUP',
    category: 'Layout',
    icon: PanelsTopLeft,
    defaultSize: { width: 600, height: 400 },
    defaultVisible: false,
    defaultConfig: {
      title: 'Popup',
      background: '#ffffff',
      borderColor: '#dbe3ef',
      borderWidth: 1,
      radius: 8,
      backdropColor: 'rgba(15, 23, 42, 0.55)',
      closeOnBackdrop: true,
    },
  },
  {
    type: 'GROUP',
    label: 'Group Frame',
    category: 'Layout',
    icon: SquareDashed,
    defaultSize: { width: 420, height: 260 },
    defaultConfig: { background: 'transparent', borderColor: '#94a3b8', borderWidth: 1, radius: 8 },
  },
  {
    type: 'POPUP_BUTTON',
    label: 'Popup Button',
    descriptionKey: 'designer.palette.descriptions.POPUP_BUTTON',
    category: 'Controls',
    icon: PanelsTopLeft,
    defaultSize: { width: 170, height: 48 },
    defaultConfig: { text: 'Open Popup', variant: 'primary' },
  },
  {
    type: 'PUSH_BUTTON',
    label: 'Push Button',
    category: 'Controls',
    icon: CircleDot,
    defaultSize: { width: 150, height: 48 },
    defaultConfig: { text: 'Start', variant: 'primary' },
  },
  {
    type: 'TOGGLE_BUTTON',
    label: 'Toggle Button',
    category: 'Controls',
    icon: ToggleRight,
    defaultSize: { width: 150, height: 48 },
    defaultConfig: { textOn: 'Running', textOff: 'Stopped', value: true },
  },
  {
    type: 'ROCKER_BUTTON',
    label: 'Rocker Button',
    category: 'Controls',
    icon: CircleDot,
    defaultSize: { width: 180, height: 48 },
    defaultConfig: { value: 50, step: 1, unit: '%' },
  },
  {
    type: 'NAVIGATION_BUTTON',
    label: 'Navigation',
    category: 'Controls',
    icon: Blocks,
    defaultSize: { width: 170, height: 48 },
    defaultConfig: { text: 'Overview' },
  },
  {
    type: 'LANGUAGE_SELECTOR',
    label: 'Language Selector',
    category: 'Controls',
    icon: Languages,
    defaultSize: { width: 52, height: 52 },
    defaultConfig: { color: '#2563eb', iconSize: 22 },
  },
  {
    type: 'LED',
    label: 'LED',
    category: 'Display',
    icon: Lightbulb,
    defaultSize: { width: 80, height: 60 },
    defaultConfig: { label: 'Status', state: 'on' },
  },
  {
    type: 'LINEAR_GAUGE',
    label: 'Linear Gauge',
    category: 'Display',
    icon: TrendingUp,
    defaultSize: { width: 260, height: 80 },
    defaultConfig: { label: 'Value', min: 0, max: 100, value: 50, unit: '%', color: '#2563eb' },
  },
  {
    type: 'DURATION_DISPLAY',
    label: 'Duration Display',
    category: 'Display',
    icon: Timer,
    defaultSize: { width: 180, height: 44 },
    defaultConfig: { value: 3661 },
  },
  {
    type: 'QUALITY_DISPLAY',
    label: 'Quality Display',
    category: 'Display',
    icon: Activity,
    defaultSize: { width: 260, height: 84 },
    defaultConfig: { label: 'Quality', value: 98, target: 100, tolerance: 5, unit: '%' },
  },
  {
    type: 'TANK',
    label: 'Tank / Level',
    category: 'Display',
    icon: Container,
    defaultSize: { width: 130, height: 240 },
    defaultConfig: { value: 65, unit: '%', fillColor: '#38bdf8' },
  },
  {
    type: 'DATETIME',
    label: 'Date & Time',
    category: 'Display',
    icon: Clock3,
    defaultSize: { width: 220, height: 44 },
    defaultConfig: {
      format: 'HH:mm:ss DD/MM/YYYY',
      timeSource: 'realtime',
      textAlign: 'center',
    },
  },
  {
    type: 'ALARM_INFO',
    label: 'Alarm Info',
    category: 'Data',
    icon: Bell,
    defaultSize: { width: 420, height: 120 },
    defaultConfig: { title: 'Active alarm', severity: 'High', message: 'Alarm details', source: 'Source' },
  },
  {
    type: 'MOTOR',
    label: 'Motor',
    category: 'Industrial',
    icon: Cog,
    defaultSize: { width: 120, height: 120 },
    defaultConfig: { label: 'Motor', state: 'running' },
  },
  {
    type: 'PUMP',
    label: 'Pump',
    category: 'Industrial',
    icon: RotateCw,
    defaultSize: { width: 120, height: 120 },
    defaultConfig: { label: 'Pump', state: 'running' },
  },
  {
    type: 'VALVE',
    label: 'Valve',
    category: 'Industrial',
    icon: Wind,
    defaultSize: { width: 100, height: 100 },
    defaultConfig: { label: 'Valve', state: 'open' },
  },
  {
    type: 'PIPE',
    label: 'Pipe',
    category: 'Industrial',
    icon: MoveHorizontal,
    defaultSize: { width: 200, height: 28 },
    defaultConfig: { direction: 'horizontal', flowing: true },
  },
  {
    type: 'CONVEYOR',
    label: 'Conveyor',
    category: 'Industrial',
    icon: Cog,
    defaultSize: { width: 260, height: 90 },
    defaultConfig: { label: 'Conveyor', state: 'running' },
  },
  {
    type: 'FAN',
    label: 'Fan',
    category: 'Industrial',
    icon: Fan,
    defaultSize: { width: 120, height: 120 },
    defaultConfig: { label: 'Fan', state: 'running' },
  },
  {
    type: 'SENSOR',
    label: 'Sensor',
    category: 'Industrial',
    icon: RadioTower,
    defaultSize: { width: 110, height: 110 },
    defaultConfig: { label: 'Sensor', state: 'normal' },
  },
  {
    type: 'HEATER',
    label: 'Heater',
    category: 'Industrial',
    icon: Flame,
    defaultSize: { width: 120, height: 120 },
    defaultConfig: { label: 'Heater', state: 'on' },
  },
  {
    type: 'CIRCUIT_BREAKER',
    label: 'Circuit Breaker',
    category: 'Industrial',
    icon: Zap,
    defaultSize: { width: 120, height: 140 },
    defaultConfig: { label: 'Breaker', state: 'closed' },
  },
]

export { Blocks }
