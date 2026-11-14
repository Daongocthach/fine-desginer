export type ScreenType = 'PAGE' | 'POPUP'

export type ScreenStatus = 'ACTIVE' | 'WARNING' | 'OFFLINE'

export interface PopupScreenConfig {
  title?: string
  closeOnBackdrop?: boolean
  backdropColor?: string
  position?: 'center' | { x: number; y: number }
}

export interface ScreenConfig {
  popup?: PopupScreenConfig
  theme?: 'light' | 'dark'
  folder?: string
  status?: ScreenStatus
  /** @deprecated Every screen is a navigation target; ignored. */
  showInNavigation?: boolean
  requireAuth?: boolean
  customId?: string
  createdBy?: string
  lastUpdatedBy?: string
  resolutionName?: string
  thumbnailUrl?: string
  /** Screen used as this screen's frame (header, menu, alarm bar), drawn below its widgets. */
  masterScreenId?: string | null
  /** How the screen fills the window at runtime: fit (default), fitWidth, stretch or none. */
  scaleMode?: 'fit' | 'fitWidth' | 'stretch' | 'none'
}

export interface Screen {
  id: string
  projectId: string
  name: string
  description?: string | null
  type: ScreenType
  width: number
  height: number
  isStartup: boolean
  background?: string | null
  config?: ScreenConfig
  /** Incremented by the server on every saved design. */
  designVersion: number
  /** Position in the designer's screen list (inside its group, or among ungrouped screens). */
  sortOrder: number
  /** Group of the screen (one level); null when ungrouped. */
  groupId: string | null
  createdAt: string
  updatedAt: string
}

export interface ScreenPayload {
  projectId: string
  name: string
  description?: string
  type?: ScreenType
  width?: number
  height?: number
  isStartup?: boolean
  background?: string
  config?: ScreenConfig
}

export interface ScreenGroup {
  id: string
  projectId: string
  name: string
  /** Parent group for nested groups; null for a top-level group. */
  parentId: string | null
  sortOrder: number
  collapsed: boolean
  createdAt: string
  updatedAt: string
}

/** Whole arrangement of the screen list: group order, and each screen's group and position. */
export interface ScreenLayoutPayload {
  groups: Array<{ id: string; parentId: string | null; sortOrder: number }>
  screens: Array<{ id: string; groupId: string | null; sortOrder: number }>
}
