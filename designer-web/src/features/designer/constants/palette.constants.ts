import {
  CalendarDays,
  Code2,
  Globe,
  BarChart3,
  Bell,
  Blocks,
  Box,
  ChartNoAxesColumnIncreasing,
  ChartSpline,
  Circle,
  Clapperboard,
  CircleDot,
  CheckSquare2,
  Clock3,
  DatabaseZap,
  Table2,
  PieChart,
  ScatterChart,
  Search,
  Factory,
  Image as ImageIcon,
  Languages,
  Minus,
  MousePointerClick,
  ListFilter,
  AppWindow,
  ListTree,
  PanelTop,
  Rows3,
  Shapes,
  Square,
  SquareDashed,
  TableProperties,
  ToggleRight,
  TextAlignStart,
  TextCursorInput,
  Triangle,
  Type,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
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
 * Core widgets focused on modern dashboard monitoring,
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

const CORE_PALETTE_ITEMS: readonly DesignerPaletteItem[] = [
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
    defaultConfig: { text: 'Text', fontSize: 16, fontWeight: 400, align: 'left', verticalAlign: 'middle' },
  },
  {
    type: 'IMAGE',
    label: 'Image',
    category: 'Basic',
    icon: ImageIcon,
    defaultSize: { width: 320, height: 180 },
    defaultConfig: { src: '', objectFit: 'contain' },
  },
  {
    type: 'MODEL_3D',
    label: '3D Model',
    descriptionKey: 'designer.palette.descriptions.MODEL_3D',
    category: 'Basic',
    icon: Box,
    defaultSize: { width: 480, height: 360 },
    // Same defaults as the widget_definitions row (migration 045).
    defaultConfig: { modelUrl: '', showGrid: true, allowOrbit: true, background: 'transparent' },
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
    defaultConfig: { iconSet: 'scada', symbol: 'template-motor-pump' },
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
    // One input widget; `inputType: 'number'` in the inspector turns it into numeric entry.
    type: 'INPUT',
    label: 'Input',
    category: 'Controls',
    icon: TextCursorInput,
    defaultSize: { width: 220, height: 44 },
    defaultConfig: { inputType: 'text', value: '', placeholder: 'Enter value' },
  },
  {
    // Same INPUT widget in multi-line mode.
    paletteId: 'INPUT_MULTILINE',
    type: 'INPUT',
    label: 'Text Area',
    labelKey: 'designer.palette.items.INPUT_MULTILINE',
    descriptionKey: 'designer.palette.descriptions.INPUT_MULTILINE',
    category: 'Controls',
    icon: TextAlignStart,
    defaultSize: { width: 260, height: 100 },
    defaultConfig: { inputType: 'multiline', value: '', rows: 3 },
  },
  {
    // Same INPUT widget as a date picker (value written as YYYY-MM-DD).
    paletteId: 'INPUT_DATE',
    type: 'INPUT',
    label: 'Date Picker',
    labelKey: 'designer.palette.items.INPUT_DATE',
    descriptionKey: 'designer.palette.descriptions.INPUT_DATE',
    category: 'Controls',
    icon: CalendarDays,
    defaultSize: { width: 220, height: 44 },
    defaultConfig: { inputType: 'date', value: '' },
  },
  {
    // Same INPUT widget as a search field: bind it to a variable and bind a table's filter text to that.
    paletteId: 'INPUT_SEARCH',
    type: 'INPUT',
    label: 'Search Bar',
    labelKey: 'designer.palette.items.INPUT_SEARCH',
    descriptionKey: 'designer.palette.descriptions.INPUT_SEARCH',
    category: 'Controls',
    icon: Search,
    defaultSize: { width: 260, height: 44 },
    defaultConfig: { inputType: 'search', value: '' },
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
  {
    type: 'CHECKBOX',
    label: 'Checkbox',
    category: 'Controls',
    icon: CheckSquare2,
    defaultSize: { width: 160, height: 40 },
    defaultConfig: { label: 'Option', value: false },
  },
  {
    type: 'RADIO',
    label: 'Radio',
    category: 'Controls',
    icon: CircleDot,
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
    type: 'PIE_CHART',
    label: 'Pie Chart',
    category: 'Data',
    icon: PieChart,
    defaultSize: { width: 360, height: 260 },
    defaultConfig: { innerRadius: 0, series: PIE_SLICES },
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
  {
    type: 'HTTP_TABLE',
    label: 'HTTP Table',
    category: 'Data',
    icon: Table2,
    defaultSize: { width: 640, height: 320 },
    // Same defaults as the widget_definitions row (migration 055).
    defaultConfig: {
      title: 'HTTP Table',
      httpDatasource: '',
      httpColumns: [],
      httpPageSize: 10,
      httpRefreshMs: 0,
      httpShowSearch: true,
    },
  },
]

/**
 * Additional specialized widgets offered in the default library.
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
    type: 'HTML',
    label: 'Web View',
    labelKey: 'designer.palette.items.WEB_VIEW',
    category: 'Basic',
    icon: Globe,
    defaultSize: { width: 480, height: 320 },
    defaultConfig: { source: 'url', url: '', allowScripts: true },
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
    type: 'LANGUAGE_SELECTOR',
    label: 'Language Selector',
    category: 'Controls',
    icon: Languages,
    defaultSize: { width: 52, height: 52 },
    defaultConfig: { color: '#2563eb', iconSize: 22 },
  },
  {
    type: 'SCREEN_CONTAINER',
    label: 'Screen Container',
    descriptionKey: 'designer.palette.descriptions.SCREEN_CONTAINER',
    category: 'Layout',
    icon: AppWindow,
    defaultSize: { width: 480, height: 300 },
    defaultConfig: { pages: [], fit: 'contain', background: 'transparent' },
  },
  {
    type: 'NAV_MENU',
    label: 'Navigation Menu',
    descriptionKey: 'designer.palette.descriptions.NAV_MENU',
    category: 'Layout',
    icon: ListTree,
    defaultSize: { width: 220, height: 420 },
    defaultConfig: { items: [], background: 'transparent' },
  },
  {
    type: 'REPEATER',
    label: 'Repeater',
    descriptionKey: 'designer.palette.descriptions.REPEATER',
    category: 'Layout',
    icon: Rows3,
    defaultSize: { width: 360, height: 240 },
    // Same defaults as the widget_definitions row (migration 058).
    defaultConfig: {
      dataSource: 'jsonTag',
      direction: 'vertical',
      columns: 2,
      gap: 8,
      itemWidth: 360,
      itemHeight: 56,
      maxItems: 50,
      emptyText: '',
      background: 'transparent',
    },
  },
  {
    type: 'VIDEO',
    label: 'Video',
    descriptionKey: 'designer.palette.descriptions.VIDEO',
    category: 'Basic',
    icon: Clapperboard,
    defaultSize: { width: 320, height: 180 },
    defaultConfig: { src: '', autoplay: true, loop: true, muted: true, controls: false, objectFit: 'contain' },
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
]

/** Widgets available for new designs. Industrial graphics use Icon / Symbol. */
export const DEFAULT_PALETTE: readonly DesignerPaletteItem[] = [...CORE_PALETTE_ITEMS, ...EXTENDED_PALETTE_ITEMS]

export { Blocks }
