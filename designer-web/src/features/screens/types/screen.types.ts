export type ScreenType = 'PAGE'

export type ScreenStatus = 'ACTIVE' | 'WARNING' | 'OFFLINE'

export interface ScreenConfig {
  folder?: string
  status?: ScreenStatus
  showInNavigation?: boolean
  requireAuth?: boolean
  customId?: string
  createdBy?: string
  lastUpdatedBy?: string
  resolutionName?: string
  thumbnailUrl?: string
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
