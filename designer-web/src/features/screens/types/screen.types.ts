export type ScreenType = 'PAGE' | 'POPUP'

export type ScreenStatus = 'ACTIVE' | 'WARNING' | 'OFFLINE'

export interface ScreenConfig {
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
