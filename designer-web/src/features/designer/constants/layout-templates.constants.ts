import {
  Columns2,
  GalleryVerticalEnd,
  LayoutDashboard,
  LayoutGrid,
  LayoutPanelLeft,
  PanelBottom,
  PanelTop,
  RectangleHorizontal,
  SlidersHorizontal,
  SquareStack,
  TrendingUp,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/** Palette `symbolId` prefix of built-in layout templates (`template:<key>`). */
export const TEMPLATE_SYMBOL_PREFIX = 'template:'

export const LAYOUT_TEMPLATE_KEYS = [
  'dashboard',
  'monitorGrid',
  'equipmentCards',
  'listDetail',
  'trendAlarm',
  'controlPanel',
  'headerBar',
  'kpiRow',
  'infoCard',
  'settingsForm',
  'statusBar',
] as const

export type LayoutTemplateKey = (typeof LAYOUT_TEMPLATE_KEYS)[number]

export interface LayoutTemplateMeta {
  key: LayoutTemplateKey
  icon: LucideIcon
  /** Full-screen templates fill the screen and follow its size; sections are dropped where needed. */
  fullScreen: boolean
  /** Size of a section template when inserted (full-screen templates take the screen size). */
  size: { width: number; height: number }
}

export const LAYOUT_TEMPLATES: readonly LayoutTemplateMeta[] = [
  { key: 'dashboard', icon: LayoutDashboard, fullScreen: true, size: { width: 1920, height: 1080 } },
  { key: 'monitorGrid', icon: LayoutGrid, fullScreen: true, size: { width: 1920, height: 1080 } },
  { key: 'equipmentCards', icon: SquareStack, fullScreen: true, size: { width: 1920, height: 1080 } },
  { key: 'listDetail', icon: LayoutPanelLeft, fullScreen: true, size: { width: 1920, height: 1080 } },
  { key: 'trendAlarm', icon: TrendingUp, fullScreen: true, size: { width: 1920, height: 1080 } },
  { key: 'controlPanel', icon: Columns2, fullScreen: true, size: { width: 1920, height: 1080 } },
  { key: 'headerBar', icon: PanelTop, fullScreen: false, size: { width: 1280, height: 64 } },
  { key: 'kpiRow', icon: GalleryVerticalEnd, fullScreen: false, size: { width: 1200, height: 120 } },
  { key: 'infoCard', icon: RectangleHorizontal, fullScreen: false, size: { width: 400, height: 280 } },
  { key: 'settingsForm', icon: SlidersHorizontal, fullScreen: false, size: { width: 440, height: 320 } },
  { key: 'statusBar', icon: PanelBottom, fullScreen: false, size: { width: 1280, height: 36 } },
]
