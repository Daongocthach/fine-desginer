import {
  Activity,
  BellRing,
  ChartPie,
  ChartSpline,
  Cog,
  Cylinder,
  Gauge,
  History,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  PanelLeft,
  PanelRight,
  PanelTop,
  RotateCw,
  Settings,
  Table2,
  Thermometer,
  Workflow,
  Wind,
  type LucideIcon,
} from 'lucide-react'

export const TEMPLATE_SYMBOL_PREFIX = 'template:'
export const LAYOUT_TEMPLATE_KEYS = [
  'pumpStationOverview',
  'scadaShell',
  'appHeader',
  'leftSidebar',
  'rightSidebar',
  'processDiagram',
  'pumpUnit',
  'tankUnit',
  'valveUnit',
  'motorUnit',
  'instrumentUnit',
  'kpiTiles',
  'systemStatus',
  'dailySummary',
  'flowTrend',
  'activeAlarms',
  'eventLog',
  'factoryEquipment',
  'factorySettings',
  'factoryTrends',
  'factoryHistory',
] as const
export type LayoutTemplateKey = (typeof LAYOUT_TEMPLATE_KEYS)[number]
export type LayoutTemplateTheme = 'light' | 'dark'
/** Gallery group: complete screens, the app frame (header/menu) and content sections. */
export type LayoutTemplateGroup = 'screens' | 'frame' | 'process' | 'data' | 'factory'
export const LAYOUT_TEMPLATE_GROUPS: readonly LayoutTemplateGroup[] = ['screens', 'frame', 'process', 'data', 'factory']
export interface LayoutTemplateMeta {
  key: LayoutTemplateKey
  icon: LucideIcon
  group: LayoutTemplateGroup
  /** Covers the whole screen and follows its size (else inserted as a block of `size`). */
  fullScreen: boolean
  size: { width: number; height: number }
}
export const LAYOUT_TEMPLATES: readonly LayoutTemplateMeta[] = [
  {
    key: 'pumpStationOverview',
    icon: LayoutDashboard,
    group: 'screens',
    fullScreen: true,
    size: { width: 1680, height: 945 },
  },
  { key: 'scadaShell', icon: PanelTop, group: 'screens', fullScreen: true, size: { width: 1680, height: 945 } },
  { key: 'appHeader', icon: PanelTop, group: 'frame', fullScreen: true, size: { width: 1680, height: 76 } },
  { key: 'leftSidebar', icon: PanelLeft, group: 'frame', fullScreen: true, size: { width: 1680, height: 945 } },
  { key: 'rightSidebar', icon: PanelRight, group: 'frame', fullScreen: true, size: { width: 1680, height: 945 } },
  { key: 'processDiagram', icon: Workflow, group: 'process', fullScreen: false, size: { width: 1468, height: 368 } },
  { key: 'pumpUnit', icon: RotateCw, group: 'process', fullScreen: false, size: { width: 520, height: 230 } },
  { key: 'tankUnit', icon: Cylinder, group: 'process', fullScreen: false, size: { width: 300, height: 360 } },
  { key: 'valveUnit', icon: Wind, group: 'process', fullScreen: false, size: { width: 400, height: 230 } },
  { key: 'motorUnit', icon: Cog, group: 'process', fullScreen: false, size: { width: 440, height: 236 } },
  { key: 'instrumentUnit', icon: Thermometer, group: 'process', fullScreen: false, size: { width: 300, height: 230 } },
  { key: 'kpiTiles', icon: Gauge, group: 'data', fullScreen: false, size: { width: 575, height: 210 } },
  { key: 'systemStatus', icon: ListChecks, group: 'data', fullScreen: false, size: { width: 440, height: 210 } },
  { key: 'dailySummary', icon: Activity, group: 'data', fullScreen: false, size: { width: 430, height: 210 } },
  { key: 'flowTrend', icon: ChartSpline, group: 'data', fullScreen: false, size: { width: 600, height: 240 } },
  { key: 'activeAlarms', icon: BellRing, group: 'data', fullScreen: false, size: { width: 430, height: 240 } },
  { key: 'eventLog', icon: History, group: 'data', fullScreen: false, size: { width: 430, height: 240 } },
  { key: 'factoryEquipment', icon: LayoutGrid, group: 'factory', fullScreen: true, size: { width: 1680, height: 945 } },
  { key: 'factorySettings', icon: Settings, group: 'factory', fullScreen: true, size: { width: 1680, height: 945 } },
  { key: 'factoryTrends', icon: ChartPie, group: 'factory', fullScreen: true, size: { width: 1680, height: 945 } },
  { key: 'factoryHistory', icon: Table2, group: 'factory', fullScreen: true, size: { width: 1680, height: 945 } },
]

/** Height of the app header template; its content is freely placed, so it does not depend on the width. */
export const APP_HEADER_HEIGHT = 76
export const SIDEBAR_TEMPLATE_WIDTH = 188

export function layoutTemplateSize(key: LayoutTemplateKey, screen: { width: number; height: number }) {
  const meta = LAYOUT_TEMPLATES.find((template) => template.key === key)
  if (key === 'appHeader') return { width: screen.width, height: APP_HEADER_HEIGHT }
  if (!meta || meta.fullScreen) return { width: screen.width, height: screen.height }
  // Sections are drawn for their own size and shrink to fit a smaller screen.
  return { width: Math.min(meta.size.width, screen.width), height: Math.min(meta.size.height, screen.height) }
}
