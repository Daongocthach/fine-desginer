import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'

/**
 * One widget per widget type (plus a few config variants), with the config a new widget
 * gets today from the palette, a migration or the seed (13/10/2026).
 *
 * Kept as literals on purpose: the widget catalog work (P1/P2, see
 * `.agents/tasks/widget-catalog/alias-map.md`) changes the palette, and this fixture must
 * keep describing the screens saved before that work.
 */
interface FixtureEntry {
  /** Unique key; also the snapshot name. */
  key: string
  type: string
  width: number
  height: number
  config: WidgetConfig
}

const series = (index: number, color: string, staticValue?: number) => ({
  id: `series_${index}`,
  name: '',
  color,
  visible: true,
  lineStyle: 'solid',
  ...(staticValue !== undefined ? { staticValue } : {}),
})
const PIE_SLICES = [series(1, '#2563eb', 50), series(2, '#16a34a', 30), series(3, '#f59e0b', 20)]
const OPTIONS = [
  { label: 'Automatic', value: 'auto' },
  { label: 'Manual', value: 'manual' },
]

const ENTRIES: readonly FixtureEntry[] = [
  // Layout
  {
    key: 'PANEL',
    type: 'PANEL',
    width: 420,
    height: 260,
    config: { background: '#ffffff', borderColor: '#dbe3ef', borderWidth: 1, radius: 12, shadowSize: 'sm' },
  },
  {
    key: 'GROUP',
    type: 'GROUP',
    width: 420,
    height: 260,
    config: { background: 'transparent', borderColor: '#94a3b8', borderWidth: 1, radius: 8 },
  },
  {
    key: 'POPUP',
    type: 'POPUP',
    width: 600,
    height: 400,
    config: {
      title: 'Popup',
      background: '#ffffff',
      borderColor: '#dbe3ef',
      borderWidth: 1,
      radius: 8,
      backdropColor: 'rgba(15, 23, 42, 0.55)',
      closeOnBackdrop: true,
    },
  },
  // Basic
  {
    key: 'TEXT',
    type: 'TEXT',
    width: 180,
    height: 40,
    config: { text: 'Text', fontSize: 16, fontWeight: 400, align: 'center', verticalAlign: 'middle' },
  },
  { key: 'IMAGE', type: 'IMAGE', width: 320, height: 180, config: { src: '', objectFit: 'contain' } },
  {
    key: 'IMAGE_STATES',
    type: 'IMAGE',
    width: 200,
    height: 140,
    config: { src: '', value: 'off', states: [] },
  },
  {
    key: 'MODEL_3D',
    type: 'MODEL_3D',
    width: 480,
    height: 360,
    config: { modelUrl: '', showGrid: true, allowOrbit: true, background: 'transparent' },
  },
  { key: 'HTML', type: 'HTML', width: 320, height: 180, config: {} },
  { key: 'RECTANGLE', type: 'RECTANGLE', width: 100, height: 100, config: { fill: '#ffffff', stroke: '#dbe3ef' } },
  { key: 'ELLIPSE', type: 'ELLIPSE', width: 100, height: 100, config: { fill: '#ffffff', stroke: '#dbe3ef' } },
  { key: 'TRIANGLE', type: 'TRIANGLE', width: 100, height: 100, config: { fill: '#ffffff', stroke: '#dbe3ef' } },
  { key: 'LINE', type: 'LINE', width: 220, height: 2, config: { stroke: '#dbe3ef', strokeWidth: 2 } },
  {
    key: 'ICON_LUCIDE',
    type: 'ICON',
    width: 64,
    height: 64,
    config: { iconSet: 'lucide', icon: 'activity', color: '#2563eb', strokeWidth: 2 },
  },
  {
    key: 'ICON_SCADA',
    type: 'ICON',
    width: 120,
    height: 120,
    config: { iconSet: 'scada', symbol: 'template-motor-pump' },
  },
  {
    key: 'ICON_SVG',
    type: 'ICON',
    width: 64,
    height: 64,
    config: {
      iconSet: 'svg',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor"/></svg>',
      color: '#2563eb',
    },
  },
  // Display
  {
    key: 'NUMERIC_VALUE',
    type: 'NUMERIC_VALUE',
    width: 160,
    height: 64,
    config: { value: 0, decimals: 1, unit: '' },
  },
  {
    key: 'PROGRESS_BAR',
    type: 'PROGRESS_BAR',
    width: 240,
    height: 24,
    config: { value: 87, unit: '%', color: '#2563eb' },
  },
  {
    key: 'DATETIME',
    type: 'DATETIME',
    width: 220,
    height: 44,
    config: { format: 'HH:mm:ss DD/MM/YYYY', timeSource: 'realtime', textAlign: 'center' },
  },
  // Controls
  { key: 'BUTTON', type: 'BUTTON', width: 150, height: 48, config: { text: 'Button', variant: 'primary' } },
  { key: 'PUSH_BUTTON', type: 'PUSH_BUTTON', width: 150, height: 48, config: { text: 'Start', variant: 'primary' } },
  {
    key: 'PUSH_BUTTON_MOMENTARY',
    type: 'PUSH_BUTTON',
    width: 150,
    height: 48,
    config: { text: 'Jog', variant: 'primary', behavior: 'momentary' },
  },
  {
    key: 'TOGGLE_BUTTON',
    type: 'TOGGLE_BUTTON',
    width: 150,
    height: 48,
    config: { textOn: 'Running', textOff: 'Stopped', value: true },
  },
  {
    key: 'NAVIGATION_BUTTON',
    type: 'NAVIGATION_BUTTON',
    width: 170,
    height: 48,
    config: { text: 'Overview' },
  },
  {
    key: 'POPUP_BUTTON',
    type: 'POPUP_BUTTON',
    width: 170,
    height: 48,
    config: { text: 'Open Popup', variant: 'primary' },
  },
  { key: 'SWITCH', type: 'SWITCH', width: 130, height: 48, config: { label: 'Enable', value: false } },
  {
    key: 'ROCKER_BUTTON',
    type: 'ROCKER_BUTTON',
    width: 180,
    height: 48,
    config: { value: 50, step: 1, unit: '%' },
  },
  { key: 'CHECKBOX', type: 'CHECKBOX', width: 160, height: 40, config: { label: 'Option', value: false } },
  {
    key: 'INPUT_NUMBER',
    type: 'INPUT',
    width: 160,
    height: 44,
    config: { inputType: 'number', value: 50, unit: '%' },
  },
  { key: 'SLIDER', type: 'SLIDER', width: 220, height: 48, config: { min: 0, max: 100, step: 1 } },
  {
    key: 'INPUT',
    type: 'INPUT',
    width: 220,
    height: 44,
    config: { inputType: 'text', value: '', placeholder: 'Enter value' },
  },
  { key: 'SELECT', type: 'SELECT', width: 220, height: 44, config: { value: 'auto', options: OPTIONS } },
  { key: 'RADIO', type: 'RADIO', width: 160, height: 40, config: { label: 'Option', value: false } },
  // Data
  {
    key: 'CHART',
    type: 'CHART',
    width: 460,
    height: 260,
    config: { chartType: 'bar', series: [series(1, '#2563eb')] },
  },
  // CHART saved before `chartType` existed: drawn as a line.
  { key: 'CHART_LEGACY_LINE', type: 'CHART', width: 460, height: 260, config: { series: [series(1, '#2563eb')] } },
  {
    key: 'REALTIME_TREND',
    type: 'REALTIME_TREND',
    width: 500,
    height: 260,
    config: { series: [series(1, '#2563eb')] },
  },
  {
    key: 'AREA_CHART',
    type: 'AREA_CHART',
    width: 500,
    height: 260,
    config: { areaMode: 'standard', series: [series(1, '#2563eb')] },
  },
  { key: 'PIE_CHART', type: 'PIE_CHART', width: 360, height: 260, config: { donutHoleSize: 0, series: PIE_SLICES } },
  {
    key: 'DONUT_CHART',
    type: 'DONUT_CHART',
    width: 360,
    height: 260,
    config: { donutHoleSize: 0.6, series: PIE_SLICES },
  },
  {
    key: 'SCATTER_CHART',
    type: 'SCATTER_CHART',
    width: 460,
    height: 260,
    config: { series: [series(1, '#2563eb')] },
  },
  { key: 'TAG_TABLE', type: 'TAG_TABLE', width: 420, height: 240, config: { title: 'Table', rows: [] } },
  {
    key: 'TAG_TABLE_TAG_LIST',
    type: 'TAG_TABLE',
    width: 560,
    height: 320,
    config: { title: 'Tag Monitor', rowSource: 'tags', pageSize: 10 },
  },
  {
    key: 'DATA_TABLE',
    type: 'DATA_TABLE',
    width: 640,
    height: 320,
    config: { title: 'Database Table', dataMaxRows: 100, dataRefreshMs: 0, dataPageSize: 10, dataShowSearch: true },
  },
  {
    key: 'HTTP_TABLE',
    type: 'HTTP_TABLE',
    width: 640,
    height: 320,
    config: {
      title: 'HTTP Table',
      httpDatasource: '',
      httpColumns: [],
      httpPageSize: 10,
      httpRefreshMs: 0,
      httpShowSearch: true,
    },
  },
  { key: 'ALARM_LIST', type: 'ALARM_LIST', width: 640, height: 320, config: {} },
  {
    key: 'ALARM_INFO',
    type: 'ALARM_INFO',
    width: 420,
    height: 120,
    config: { title: 'Active alarm', severity: 'High', message: 'Alarm details', source: 'Source' },
  },
  // System
  {
    key: 'LANGUAGE_SELECTOR',
    type: 'LANGUAGE_SELECTOR',
    width: 52,
    height: 52,
    config: { color: '#2563eb', iconSize: 22 },
  },
  {
    key: 'SCREEN_CONTAINER',
    type: 'SCREEN_CONTAINER',
    width: 480,
    height: 300,
    config: { pages: [], fit: 'contain', background: 'transparent' },
  },
  {
    key: 'NAV_MENU',
    type: 'NAV_MENU',
    width: 220,
    height: 420,
    config: {
      items: [
        { id: 'overview', label: 'Overview', icon: 'layout-dashboard', targetScreenId: 'screen-overview' },
        {
          id: 'area',
          label: 'Area 1',
          icon: 'factory',
          expand: 'always',
          children: [{ id: 'line', label: 'Line 1', icon: 'boxes', targetScreenId: 'screen-line' }],
        },
        { id: 'security', label: 'Security', icon: 'shield-check', dividerBefore: true },
      ],
      previewScreenId: 'screen-line',
    },
  },
  {
    key: 'VIDEO',
    type: 'VIDEO',
    width: 320,
    height: 180,
    config: { src: '', autoplay: true, loop: true, muted: true, controls: false, objectFit: 'contain' },
  },
  {
    key: 'REPEATER',
    type: 'REPEATER',
    width: 360,
    height: 240,
    config: { dataSource: 'jsonTag', direction: 'vertical', gap: 8, itemWidth: 360, itemHeight: 56, maxItems: 50 },
  },
  // Dropped (Q4): no catalog row, debug widget that loads project tags.
]

/** Widget keys left out of render snapshots (dropped types that need live services). */
export const SNAPSHOT_EXCLUDED_KEYS: readonly string[] = []

const COLUMNS = 6
const CELL = { width: 680, height: 420 }

/** Widgets of the fixture screen, laid out on a grid so none overlap. */
export const ALL_WIDGET_TYPES_WIDGETS: readonly DesignerWidget[] = ENTRIES.map((entry, index) => ({
  id: `fixture-${entry.key.toLowerCase().replaceAll('_', '-')}`,
  type: entry.type,
  name: entry.key,
  x: (index % COLUMNS) * CELL.width,
  y: Math.floor(index / COLUMNS) * CELL.height,
  width: entry.width,
  height: entry.height,
  rotation: 0,
  zIndex: index,
  visible: entry.type !== 'POPUP',
  config: entry.config,
  bindings: [],
  actions: [],
}))

/** Distinct widget types in the fixture. */
export const ALL_WIDGET_TYPES: readonly string[] = [...new Set(ENTRIES.map((entry) => entry.type))]
