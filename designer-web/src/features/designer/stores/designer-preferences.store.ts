import { create } from 'zustand'
import { storage, STORAGE_KEYS } from '@/utils/storage'
import { DEFAULT_GRID_COLOR } from '../constants/designer.constants'
import type { ProjectSidebarTab } from '../types/designer.types'

/** Editor layout and view preferences of this browser; shared by every screen. */
export interface DesignerPreferences {
  leftSidebarOpen: boolean
  leftSidebarTab: ProjectSidebarTab
  rightSidebarOpen: boolean
  /** Width of the left panel; stored under a new name since the nav rail moved to the header, so old wider values are not reused. */
  leftPanelWidth: number
  /** Width of the left panel on the data-heavy tabs (see `isWideSidebarTab`). */
  leftWidePanelWidth: number
  /** Screen list shown above the widget library. */
  screensSectionOpen: boolean
  rightSidebarWidth: number
  showGrid: boolean
  gridColor: string
  showRulers: boolean
  /** Widget types inserted last, newest first. */
  recentWidgetTypes: string[]
}

export const SIDEBAR_WIDTH_LIMITS = {
  left: { min: 220, max: 560, default: 320 },
  leftWide: { min: 360, max: 960, default: 520 },
  right: { min: 260, max: 560, default: 340 },
} as const

/** Earlier default widths: a stored value equal to one was never resized, so the current default applies. */
const PREVIOUS_LEFT_DEFAULTS: readonly unknown[] = [300, 260]
const PREVIOUS_RIGHT_DEFAULTS: readonly unknown[] = [300]

const RECENT_LIMIT = 6

const VALID_SIDEBAR_TABS = new Set<string>([
  'widgets',
  'components',
  'templates',
  'screens',
  'communication',
  'database',
  'restApi',
  'tags',
  'data',
  'code',
  'alarms',
  'agent',
  'languages',
  'access',
  'settings',
])

function parseSidebarTab(value: unknown): ProjectSidebarTab {
  return typeof value === 'string' && VALID_SIDEBAR_TABS.has(value) ? (value as ProjectSidebarTab) : 'widgets'
}

/** Tabs holding tables and forms: they get a wider panel than the widget and screen lists. */
const WIDE_SIDEBAR_TABS = new Set<ProjectSidebarTab>([
  'tags',
  'data',
  'database',
  'restApi',
  'code',
  'alarms',
  'settings',
])

export function isWideSidebarTab(tab: ProjectSidebarTab): boolean {
  return WIDE_SIDEBAR_TABS.has(tab)
}

const DEFAULT_PREFERENCES: DesignerPreferences = {
  leftSidebarOpen: true,
  leftSidebarTab: 'widgets',
  rightSidebarOpen: true,
  leftPanelWidth: SIDEBAR_WIDTH_LIMITS.left.default,
  leftWidePanelWidth: SIDEBAR_WIDTH_LIMITS.leftWide.default,
  screensSectionOpen: true,
  rightSidebarWidth: SIDEBAR_WIDTH_LIMITS.right.default,
  showGrid: true,
  gridColor: DEFAULT_GRID_COLOR,
  showRulers: true,
  recentWidgetTypes: [],
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback
}

/** Reads stored preferences, ignoring anything malformed. */
export function parseDesignerPreferences(raw: string | null): DesignerPreferences {
  if (!raw) return DEFAULT_PREFERENCES
  let parsed: Partial<Record<keyof DesignerPreferences, unknown>>
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object') return DEFAULT_PREFERENCES
    parsed = value as typeof parsed
  } catch {
    return DEFAULT_PREFERENCES
  }
  const bool = (key: keyof DesignerPreferences) =>
    typeof parsed[key] === 'boolean' ? (parsed[key] as boolean) : (DEFAULT_PREFERENCES[key] as boolean)
  return {
    leftSidebarOpen: bool('leftSidebarOpen'),
    leftSidebarTab: parseSidebarTab(parsed.leftSidebarTab),
    rightSidebarOpen: bool('rightSidebarOpen'),
    leftPanelWidth: clamp(
      PREVIOUS_LEFT_DEFAULTS.includes(parsed.leftPanelWidth) ? undefined : parsed.leftPanelWidth,
      SIDEBAR_WIDTH_LIMITS.left.min,
      SIDEBAR_WIDTH_LIMITS.left.max,
      SIDEBAR_WIDTH_LIMITS.left.default,
    ),
    leftWidePanelWidth: clamp(
      parsed.leftWidePanelWidth,
      SIDEBAR_WIDTH_LIMITS.leftWide.min,
      SIDEBAR_WIDTH_LIMITS.leftWide.max,
      SIDEBAR_WIDTH_LIMITS.leftWide.default,
    ),
    screensSectionOpen: bool('screensSectionOpen'),
    rightSidebarWidth: clamp(
      PREVIOUS_RIGHT_DEFAULTS.includes(parsed.rightSidebarWidth) ? undefined : parsed.rightSidebarWidth,
      SIDEBAR_WIDTH_LIMITS.right.min,
      SIDEBAR_WIDTH_LIMITS.right.max,
      SIDEBAR_WIDTH_LIMITS.right.default,
    ),
    showGrid: bool('showGrid'),
    gridColor:
      typeof parsed.gridColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(parsed.gridColor)
        ? parsed.gridColor
        : DEFAULT_GRID_COLOR,
    showRulers: bool('showRulers'),
    recentWidgetTypes: Array.isArray(parsed.recentWidgetTypes)
      ? parsed.recentWidgetTypes.filter((type): type is string => typeof type === 'string').slice(0, RECENT_LIMIT)
      : [],
  }
}

interface DesignerPreferencesStore extends DesignerPreferences {
  setPreference: <K extends keyof DesignerPreferences>(key: K, value: DesignerPreferences[K]) => void
  rememberWidgetType: (type: string) => void
}

export const useDesignerPreferences = create<DesignerPreferencesStore>()((set, get) => {
  const persist = () => {
    const state = get()
    const preferences = Object.fromEntries(
      (Object.keys(DEFAULT_PREFERENCES) as Array<keyof DesignerPreferences>).map((key) => [key, state[key]]),
    )
    storage.set(STORAGE_KEYS.designerPreferences, JSON.stringify(preferences))
  }
  return {
    ...parseDesignerPreferences(storage.get(STORAGE_KEYS.designerPreferences)),
    setPreference: (key, value) => {
      if (Object.is(get()[key], value)) return
      set({ [key]: value } as Partial<DesignerPreferencesStore>)
      persist()
    },
    rememberWidgetType: (type) => {
      const normalized = type.toUpperCase()
      const current = get().recentWidgetTypes
      if (current[0] === normalized) return
      set({ recentWidgetTypes: [normalized, ...current.filter((item) => item !== normalized)].slice(0, RECENT_LIMIT) })
      persist()
    },
  }
})
